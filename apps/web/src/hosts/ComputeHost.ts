import { Effect, Schema, Stream } from "effect"
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { WorkspaceFile } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import {
  decodeValues,
  type Block,
  type ComputeContext,
  type ComputeDefinition,
  type FieldIssue,
  type FieldSpec,
  type Fields,
  type Result,
  type ValuesOf,
} from "@liteutils/toolkit"
import { CopyButton } from "../blocks/CopyButton.ts"
import { ResultBlocks } from "../blocks/ResultBlocks.ts"
import { DeskSave } from "../commands/Desk.ts"
import { HistoryRecordTool } from "../commands/History.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { ChainBar } from "../flow/ChainBar.ts"
import {
  chainFilesFromWorkspace,
  chainHandoffFor,
  chainOutputFormat,
  chainStepInput,
  chooseChainTarget,
  ensureChainCurrent,
  saveChainAsRecipe,
} from "../flow/chainSession.ts"
import {
  adoptChainValues,
  chainSeedFor,
  consumeChainStaged,
  recordChainValues,
} from "../flow/chainStorage.ts"
import { FieldControl } from "../fields/index.ts"
import { rawValues } from "../fields/model.ts"
import { AppRoute } from "../routes.ts"
import { StatusLine } from "../shell/StatusLine.ts"
import { Button } from "../ui/index.ts"
import { readUrlState, urlStateFor } from "./computeUrl.ts"

const RawValues = Schema.Record(Schema.String, Schema.Unknown)

const ChainFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
  lastModified: Schema.Finite,
})

const ChainStaged = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("text"),
    text: Schema.String,
    format: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("files"),
    files: Schema.Array(ChainFile),
  }),
])

const ChainSeed = Schema.Struct({
  values: RawValues,
  staged: Schema.NullOr(ChainStaged),
  text: Schema.NullOr(Schema.String),
  files: Schema.Array(ChainFile),
})

const Message = UiSchema.TaggedEnum({
  FieldChanged: { field: Schema.String, value: Schema.Unknown },
  Reset: {},
  /** The client-only subscription that reads the URL and marks hydration. */
  Mounted: { values: RawValues, chain: Schema.NullOr(ChainSeed) },
  ChainChosen: { slug: Schema.String },
  ChainFilesStaged: { target: Schema.String, files: Schema.Array(WorkspaceFile) },
  ChainSaved: {},
  Regenerate: {},
  ActionRequested: { id: Schema.String },
  ActionFinished: { name: Schema.String },
  ActionFailed: { message: Schema.String },
  SaveRequested: { files: Schema.Array(Schema.instanceOf(File)) },
  DeskSaved: { count: Schema.Finite },
  DeskFailed: { message: Schema.String },
  HistoryRecorded: {},
})
type Message = typeof Message.Type

const Model = Schema.Struct({
  /** The current raw inputs, including half-typed numbers. */
  raw: RawValues,
  /** The last raw inputs that decoded without issues. */
  stable: RawValues,
  ready: Schema.Boolean,
  /** Only nondeterministic tools store a computed result in the Model. */
  result: Schema.Unknown,
  actionNote: Schema.NullOr(Schema.String),
  deskBusy: Schema.Boolean,
  deskNote: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isResult = (value: unknown): value is Result =>
  isRecord(value) && Array.isArray(value["blocks"])

const resultOf = (value: unknown): Result | undefined => (isResult(value) ? value : undefined)

const issueCount = (issues: ReadonlyArray<FieldIssue>): number => issues.length

const isVisible = (field: FieldSpec, raw: Readonly<Record<string, unknown>>): boolean => {
  if (field.visibleWhen === undefined) return true
  const actual = raw[field.visibleWhen.field]
  return field.visibleWhen.is.some((expected) =>
    typeof expected === "boolean" ? actual === expected : String(actual) === expected,
  )
}

const computeContext = (presetSlug: string): ComputeContext => ({
  now: new Date(),
  random: () => {
    const buffer = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buffer)
    return (buffer[0] ?? 0) / 0x1_0000_0000
  },
  presetSlug,
  locale: typeof navigator === "undefined" ? "en-US" : navigator.language,
})

const errorResult = (error: unknown): Result => {
  // A compute function throwing is a bug, not an expected invalid input.
  // Expected invalid input returns a notice block from the tool itself.
  console.error("[liteutils] compute failed", error)
  return {
    blocks: [
      {
        kind: "notice",
        tone: "error",
        title: "This tool could not finish the calculation.",
        body: "The input was kept. Adjust a field and the result will update again.",
      },
    ],
  }
}

const downloadBlock = (block: Extract<Block, { kind: "file" }>): void => {
  if (typeof document === "undefined") return
  const url = URL.createObjectURL(block.data)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = block.name
  anchor.rel = "noopener"
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const deskFilesFor = (result: Result, slug: string): ReadonlyArray<File> => {
  const files: Array<File> = []
  for (const block of result.blocks) {
    if (block.kind === "file") {
      files.push(new File([block.data], block.name, { type: block.mime }))
    }
  }
  if (files.length > 0) return files
  const text = result.primaryText?.trim() ?? ""
  if (text.length === 0) return files
  return [new File([`${text}\n`], `${slug}-result.txt`, { type: "text/plain" })]
}

const skeleton = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class("flex flex-col gap-3")
    .attr("data-compute-skeleton", "")
    .attr("aria-busy", "true")
    .children(
      h.div.class(
        "h-[96px] animate-pulse rounded-[var(--radius-card)] border border-hairline bg-surface-2 motion-reduce:animate-none",
      ),
      h.div.class(
        "h-24 animate-pulse rounded-[var(--radius-card)] border border-hairline bg-surface-2 motion-reduce:animate-none",
      ),
      h.p
        .class("m-0 text-xs leading-relaxed text-ink-3")
        .children("Generating a fresh result in this browser."),
    )

const noResult = <Msg>(h: Html.H<Msg>, message: string) =>
  h.div
    .class("rounded-[var(--radius-card)] border border-warn/30 bg-warn/10 px-4 py-3")
    .attr("data-compute-unavailable", "")
    .children(h.p.class("m-0 text-sm text-ink-2").children(message))

/**
 * A compute host is built from one loaded implementation. The implementation
 * is loaded through `generated/registry.ts` by the lazy wrapper; this factory
 * is synchronous so its view, including the default result, is rendered
 * during prerender.
 */
export const makeComputeHost = <F extends Fields>(
  definition: ComputeDefinition<F>,
  pageSlug: string,
) => {
  const meta = definition.meta
  const fields = meta.fields
  const preset = meta.presets.find((candidate) => candidate.slug === pageSlug) ?? meta.presets[0]
  const presetSlug = preset.slug
  const locked = new Set(Object.keys(preset.locked ?? {}))
  const defaults = rawValues(fields, {
    ...preset.defaults,
    ...preset.locked,
  })
  const primaryFieldKey =
    Object.entries(fields).find(
      ([, field]) => field.type === "text" && field.primary === true,
    )?.[0] ?? (fields["text"] === undefined ? undefined : "text")

  const chainStep = (raw: Readonly<Record<string, unknown>>) => {
    const entry = getTool(presetSlug)
    if (entry === undefined) return undefined
    return chainStepInput(entry, raw, meta.version ?? 1)
  }

  const computeSafely = (values: ValuesOf<F>): Result => {
    try {
      return definition.compute(values, computeContext(presetSlug))
    } catch (error) {
      return errorResult(error)
    }
  }

  /**
   * Writes the safe, non-default fields into the query string after the model
   * changes. It runs as a Command so the update stays pure and the effect is
   * skipped on the server.
   */
  const WriteUrl = Command.make("ComputeHostWriteUrl", { args: { raw: RawValues } }, ({ raw }) =>
    Effect.sync(() => {
      if (typeof window === "undefined") return Component.noop
      const search = urlStateFor(fields, defaults, raw, locked, window.location.search)
      const href = `${window.location.pathname}${search}${window.location.hash}`
      window.history.replaceState(window.history.state, "", href)
      return Component.noop
    }),
  )

  /** Runs a declared custom action and downloads the file block it returns. */
  const RunAction = Command.make(
    "ComputeHostAction",
    { args: { id: Schema.String, values: Schema.Unknown } },
    ({ id, values }) => {
      const action = definition.actions?.[id]
      if (action === undefined) {
        return Effect.succeed(Message.ActionFailed({ message: "That action is not available." }))
      }
      if (!isRecord(values)) {
        return Effect.succeed(
          Message.ActionFailed({ message: "The current values could not run this action." }),
        )
      }
      return Effect.tryPromise({
        try: () =>
          // The update decoded the host's raw values before it issued this
          // Command, so this is the same ValuesOf<F> the tool declared.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          action.run(values as ValuesOf<F>, computeContext(presetSlug)),
        catch: (error) =>
          error instanceof Error ? error.message : "The file could not be prepared.",
      }).pipe(
        Effect.map((block) => {
          downloadBlock(block)
          return Message.ActionFinished({ name: block.name })
        }),
        Effect.catch((message) => Effect.succeed(Message.ActionFailed({ message }))),
      )
    },
  )

  return Html.component({
    name: "ComputeHost",
    props: Schema.Struct({}),
    model: Model,
    message: Message,
  }).make({
    init: () => ({
      raw: defaults,
      stable: defaults,
      ready: false,
      result: null,
      actionNote: null,
      deskBusy: false,
      deskNote: null,
    }),
    update: {
      FieldChanged: ($, { field, value }) => {
        const raw = { ...$.model.raw, [field]: value }
        const decoded = decodeValues(fields, raw)
        const valid = issueCount(decoded.issues) === 0
        const result =
          meta.nondeterministic && valid ? computeSafely(decoded.values) : $.model.result
        if (valid) recordChainValues(presetSlug, raw)
        return $.set({
          ...$.model,
          raw,
          stable: valid ? raw : $.model.stable,
          result,
          actionNote: null,
          deskNote: null,
        }).run(WriteUrl.make({ raw }))
      },
      Reset: ($) => {
        const decoded = decodeValues(fields, defaults)
        const result =
          meta.nondeterministic && issueCount(decoded.issues) === 0
            ? computeSafely(decoded.values)
            : $.model.result
        recordChainValues(presetSlug, defaults)
        return $.set({
          ...$.model,
          raw: defaults,
          stable: defaults,
          result,
          actionNote: null,
          deskNote: null,
        }).run(WriteUrl.make({ raw: defaults }))
      },
      Mounted: ($, { values, chain }) => {
        let raw = { ...$.model.raw, ...values }
        if (chain !== null) {
          raw = { ...defaults, ...chain.values }
          if (
            chain.staged !== null &&
            chain.staged.type === "text" &&
            primaryFieldKey !== undefined
          ) {
            raw = { ...raw, [primaryFieldKey]: chain.staged.text }
          } else if (chain.text !== null && primaryFieldKey !== undefined) {
            raw = { ...raw, [primaryFieldKey]: chain.text }
          }
        }
        const decoded = decodeValues(fields, raw)
        const valid = issueCount(decoded.issues) === 0
        const result =
          meta.nondeterministic && valid ? computeSafely(decoded.values) : $.model.result
        if (chain !== null) {
          adoptChainValues(presetSlug, raw, {
            impl: meta.id,
            kind: "compute",
            v: meta.version ?? 1,
          })
          consumeChainStaged(presetSlug)
        }
        return $.set({
          ...$.model,
          raw,
          stable: valid ? raw : $.model.stable,
          result,
          ready: true,
        }).run(
          HistoryRecordTool.make({ slug: presetSlug, name: preset.name }).pipe(
            Command.map(() => Message.HistoryRecorded()),
          ),
        )
      },
      Regenerate: ($) => {
        if (!meta.nondeterministic) return $.model
        const decoded = decodeValues(fields, $.model.raw)
        if (issueCount(decoded.issues) > 0) return $.model
        return {
          ...$.model,
          stable: $.model.raw,
          result: computeSafely(decoded.values),
        }
      },
      ActionRequested: ($, { id }) => {
        const decoded = decodeValues(fields, $.model.raw)
        if (issueCount(decoded.issues) > 0) return $.model
        return $.set({ ...$.model, actionNote: null }).run(
          RunAction.make({ id, values: decoded.values }),
        )
      },
      ActionFinished: ($, { name }) => ({ ...$.model, actionNote: `Downloaded ${name}.` }),
      ActionFailed: ($, { message }) => ({ ...$.model, actionNote: message }),
      ChainChosen: ($, { slug }) => {
        const from = chainStep($.model.raw)
        const target = getTool(slug)
        if (from === undefined || target === undefined) {
          return { ...$.model, actionNote: "That next tool is not available." }
        }
        const decoded = decodeValues(fields, $.model.raw)
        if (issueCount(decoded.issues) > 0) {
          return { ...$.model, actionNote: "Fix the highlighted field before continuing." }
        }
        const current =
          meta.nondeterministic && resultOf($.model.result) !== undefined
            ? resultOf($.model.result)
            : computeSafely(decoded.values)
        if (current === undefined) {
          return { ...$.model, actionNote: "There is no result to pass on yet." }
        }
        ensureChainCurrent(from)
        const handoff = chainHandoffFor(
          slug,
          current,
          chainOutputFormat(getTool(presetSlug), meta.output ?? "text"),
        )
        if (!handoff.ok) return { ...$.model, actionNote: handoff.message }
        if (handoff.type === "text") {
          const pushed = chooseChainTarget(from, slug, handoff.staged)
          if (!pushed.ok) return { ...$.model, actionNote: pushed.message }
          return $.set({ ...$.model, actionNote: null }).run(
            Router.Push.make({
              route: AppRoute.Tool({ params: { slug } }),
            }).pipe(Command.asNoop),
          )
        }
        return $.set({ ...$.model, actionNote: null }).run(
          StageFiles.make({ files: [...handoff.files] }).pipe(
            Command.map((files) =>
              Message.ChainFilesStaged({
                target: slug,
                files: files.map((file) => ({ ...file })),
              }),
            ),
          ),
        )
      },
      ChainFilesStaged: ($, { target, files }) => {
        const from = chainStep($.model.raw)
        if (from === undefined) {
          return { ...$.model, actionNote: "The current step could not be recorded." }
        }
        const pushed = chooseChainTarget(from, target, {
          type: "files",
          files: chainFilesFromWorkspace(files),
        })
        if (!pushed.ok) return { ...$.model, actionNote: pushed.message }
        return $.set({ ...$.model, actionNote: null }).run(
          Router.Push.make({
            route: AppRoute.Tool({ params: { slug: target } }),
          }).pipe(Command.asNoop),
        )
      },
      ChainSaved: ($) => {
        const from = chainStep($.model.raw)
        if (from === undefined) {
          return { ...$.model, actionNote: "This tool is not part of a chain." }
        }
        ensureChainCurrent(from)
        const saved = saveChainAsRecipe()
        return {
          ...$.model,
          actionNote: saved.message,
        }
      },
      SaveRequested: ($, { files }) =>
        $.set({ ...$.model, deskBusy: true, deskNote: null }).run(
          DeskSave.make({ files: [...files] }).pipe(
            Command.map((result) =>
              result.error === null
                ? Message.DeskSaved({ count: result.entries.length })
                : Message.DeskFailed({ message: result.error }),
            ),
          ),
        ),
      DeskSaved: ($, { count }) => ({
        ...$.model,
        deskBusy: false,
        deskNote: `Saved ${count} ${count === 1 ? "file" : "files"} to the Desk.`,
      }),
      DeskFailed: ($, { message }) => ({ ...$.model, deskBusy: false, deskNote: message }),
      // The mounted lifecycle records the visit; nothing in the model changes.
      HistoryRecorded: ($) => $.model,
    },
    subscriptions: () => [
      Subscription.make("compute-host-mounted", 0, () =>
        Stream.fromEffect(
          Effect.sync(() =>
            Message.Mounted({
              values: readUrlState(
                fields,
                locked,
                typeof window === "undefined" ? "" : window.location.search,
              ),
              chain: chainSeedFor(presetSlug),
            }),
          ),
        ),
      ),
    ],
    view: (h, model) => {
      const current = decodeValues(fields, model.raw)
      const issues = current.issues
      const stableDecoded = decodeValues(fields, model.stable)
      const memoResult = resultOf(model.result)
      const result = meta.nondeterministic
        ? model.ready
          ? memoResult
          : undefined
        : issueCount(stableDecoded.issues) === 0
          ? computeSafely(stableDecoded.values)
          : undefined
      const stale = issueCount(issues) > 0 && result !== undefined
      const status =
        issueCount(issues) > 0
          ? { label: "Fix the highlighted field", tone: "warn" as const }
          : result === undefined && meta.nondeterministic
            ? { label: "Generating a fresh result", tone: "idle" as const }
            : { label: "Updated", tone: "done" as const }

      const visible = Object.entries(fields).filter(
        ([key, field]) =>
          !locked.has(key) && field.advanced !== true && isVisible(field, model.raw),
      )
      const advanced = Object.entries(fields).filter(
        ([key, field]) =>
          !locked.has(key) && field.advanced === true && isVisible(field, model.raw),
      )
      const primaryEntry =
        Object.entries(fields).find(
          ([key, field]) =>
            !locked.has(key) &&
            field.advanced !== true &&
            field.type === "text" &&
            field.primary === true &&
            isVisible(field, model.raw),
        ) ?? undefined
      const primaryKey = primaryEntry?.[0]

      const renderField = ([key, field]: readonly [string, FieldSpec]) =>
        FieldControl(h, {
          name: key,
          spec: field,
          value: model.raw[key],
          issues,
          onChange: (value) => Message.FieldChanged({ field: key, value }),
        })

      const renderAdvanced = () =>
        advanced.length === 0
          ? null
          : h.details
              .class("group rounded-[var(--radius-field)] border border-hairline bg-card-2")
              .children(
                h.summary
                  .class(
                    "flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-ink-2",
                  )
                  .children(
                    h.span.children("More options"),
                    h.span
                      .class("font-mono text-[11px] text-ink-3")
                      .children(String(advanced.length)),
                  ),
                h.div
                  .class("flex flex-col gap-4 border-t border-hairline p-3")
                  .children(...advanced.map(renderField)),
              )

      const grouped = new Map<string, ReadonlyArray<readonly [string, FieldSpec]>>()
      for (const entry of visible) {
        const group = entry[1].group ?? ""
        const members = grouped.get(group)
        if (members === undefined) grouped.set(group, [entry])
        else grouped.set(group, [...members, entry])
      }

      const renderInputs = (className: string) =>
        h.section
          .class(
            Html.classNames(
              "flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-card shadow-card",
              className,
            ),
          )
          .children(
            h.div
              .class(
                "flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3",
              )
              .children(
                h.h2.class("m-0 text-base font-semibold text-ink").children("Inputs"),
                Button(h, {
                  variant: "quiet",
                  size: "sm",
                  shape: "compact",
                  onPress: Message.Reset(),
                })
                  .class("border border-hairline bg-card")
                  .attr("aria-label", "Reset inputs")
                  .children("Reset"),
              ),
            h.div.class("flex flex-col gap-5 p-4").children(
              ...[...grouped.entries()].map(([group, entries]) =>
                h.div
                  .key(group.length === 0 ? "ungrouped" : group)
                  .class("flex flex-col gap-4")
                  .children(
                    group.length === 0
                      ? null
                      : h.h3
                          .class(
                            "m-0 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3",
                          )
                          .children(group),
                    ...entries.map(renderField),
                  ),
              ),
              renderAdvanced(),
            ),
          )

      const actionRow = (value: Result) => {
        const files = deskFilesFor(value, presetSlug)
        const disabled = stale || issueCount(issues) > 0
        return h.div
          .class("flex flex-wrap items-center gap-2")
          .attr("data-compute-actions", "")
          .children(
            value.primaryText === undefined
              ? null
              : CopyButton(h, {
                  key: "copy-result",
                  props: {
                    text: value.primaryText,
                    label: "Copy",
                    ariaLabel: "Copy result",
                  },
                }),
            ...Object.entries(definition.actions ?? {}).map(([id, action]) =>
              Button(h, {
                variant: "secondary",
                size: "sm",
                shape: "compact",
                props: { disabled },
                onPress: Message.ActionRequested({ id }),
              }).children(action.label),
            ),
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              props: { disabled: model.deskBusy || files.length === 0 },
              onPress: Message.SaveRequested({ files: [...files] }),
            })
              .attr("data-testid", "compute-save-to-desk")
              .children(model.deskBusy ? "Saving…" : "Save to Desk"),
            meta.nondeterministic
              ? Button(h, {
                  variant: "secondary",
                  size: "sm",
                  shape: "compact",
                  props: { disabled: !model.ready },
                  onPress: Message.Regenerate(),
                }).children("Regenerate")
              : null,
          )
      }

      const note = model.actionNote ?? model.deskNote ?? null

      const renderResult = () => {
        if (result === undefined) {
          if (meta.nondeterministic && !model.ready) return skeleton(h)
          return noResult(h, "Adjust the highlighted field to see a result.")
        }
        return h.div
          .class(
            Html.classNames("flex flex-col gap-3 transition-opacity", stale ? "opacity-60" : ""),
          )
          .attr("data-compute-result", "")
          .attr("data-stale", String(stale))
          .children(
            actionRow(result),
            note === null
              ? null
              : h.p
                  .class(
                    "m-0 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-xs text-ink-3",
                  )
                  .attr("role", "status")
                  .children(note),
            ResultBlocks(h, result),
            stale
              ? null
              : ChainBar(h, {
                  current: presetSlug,
                  out: getTool(presetSlug)?.io?.out ?? null,
                  onChoose: (slug) => Message.ChainChosen({ slug }),
                  onSave: () => Message.ChainSaved(),
                  note: null,
                }),
          )
      }

      const layout = meta.layout ?? "form"
      const optionToolbar =
        layout === "split-text" && primaryKey !== undefined
          ? visible.filter(([key]) => key !== primaryKey)
          : []
      const toolbarAdvanced = layout === "split-text" && primaryKey !== undefined ? advanced : []
      const primaryField = primaryEntry === undefined ? null : renderField(primaryEntry)

      const body =
        layout === "split-text" && primaryKey !== undefined
          ? h.div
              .class("flex flex-col gap-4")
              .children(
                optionToolbar.length === 0 && toolbarAdvanced.length === 0
                  ? null
                  : h.div
                      .class(
                        "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
                      )
                      .children(
                        h.p
                          .class(
                            "m-0 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3",
                          )
                          .children("Options"),
                        h.div
                          .class("grid gap-3 sm:grid-cols-2 lg:grid-cols-4")
                          .children(...optionToolbar.map(renderField)),
                        toolbarAdvanced.length === 0
                          ? null
                          : h.div
                              .class("grid gap-3 sm:grid-cols-2 lg:grid-cols-4")
                              .children(...toolbarAdvanced.map(renderField)),
                      ),
                h.div
                  .class("grid gap-4 lg:grid-cols-2")
                  .children(
                    h.div
                      .class("flex min-h-[50vh] min-w-0 flex-col rounded-[var(--radius-card)]")
                      .children(primaryField),
                    h.div
                      .class(
                        "flex min-h-[50vh] min-w-0 flex-col justify-start rounded-[var(--radius-card)]",
                      )
                      .children(renderResult()),
                  ),
              )
          : layout === "hero"
            ? h.div
                .class("flex flex-col gap-4")
                .children(
                  h.div
                    .class(
                      "flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
                    )
                    .children(renderResult()),
                  renderInputs(""),
                )
            : h.div
                .class("grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start")
                .children(
                  renderInputs("order-2 lg:order-1"),
                  h.div
                    .class("order-1 flex min-w-0 flex-col gap-3 lg:order-2")
                    .attr("data-compute-layout", "form")
                    .children(renderResult()),
                )

      return h.div
        .class("compute-host")
        .attr("data-compute-ready", String(model.ready))
        .children(
          h.div
            .class("tool-workspace mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6")
            .attr("data-testid", "tool-workspace")
            .attr("data-compute-host", pageSlug)
            .children(body),
          StatusLine(h, status),
        )
    },
  })
}
