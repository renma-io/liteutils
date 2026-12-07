import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { FileDrop } from "effect/ui/kit"
import {
  type Block,
  type Fields,
  type WorkspaceAction,
  type WorkspaceComponentEvent,
  type WorkspaceComponentProps,
  type WorkspaceDefinition,
  type WorkspaceStatus,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { getTool, type CatalogTool } from "@liteutils/tools-catalog"
import { ResultBlocks } from "../blocks/ResultBlocks.ts"
import { releasePreviewUrl } from "../commands/JobFiles.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { LoadWorkspaceFiles } from "../commands/WorkspaceFiles.ts"
import { rawValues } from "../fields/model.ts"
import { acceptLabel, fileTypeLabel, matchesJobFile } from "./jobHostModel.ts"
import { Icon } from "../Icon.ts"
import { StatusLine } from "../shell/StatusLine.ts"
import { ToolHeader } from "../shell/ToolHeader.ts"
import { Button } from "../ui/index.ts"

export interface WorkspaceHostOptions {
  readonly tool?: CatalogTool | undefined
}

const Action = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  primary: Schema.optional(Schema.Boolean),
  disabledReason: Schema.optional(Schema.String),
})

const Status = Schema.Struct({
  text: Schema.String,
  tone: Schema.Literals(["idle", "busy", "done", "error"]),
})

const Invocation = Schema.Struct({
  action: Schema.String,
  nonce: Schema.Finite,
})

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
  file: Schema.instanceOf(File),
})
type StagedFile = typeof StagedFile.Type

const Props = Schema.Struct({
  slug: Schema.String,
  favorite: Schema.Boolean,
  staged: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      size: Schema.Finite,
    }),
  ),
})
type Props = typeof Props.Type

const Model = Schema.Struct({
  files: Schema.Array(StagedFile),
  loading: Schema.Boolean,
  stagedKey: Schema.String,
  actions: Schema.Array(Action),
  status: Status,
  outputs: Schema.Array(Schema.Unknown),
  outputUrls: Schema.Record(Schema.String, Schema.String),
  notice: Schema.NullOr(Schema.String),
  invoke: Schema.NullOr(Invocation),
  nonce: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  StagedChanged: { ids: Schema.Array(Schema.String), key: Schema.String },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesRejected: { reason: Schema.String },
  FilesStaged: { ids: Schema.Array(Schema.String) },
  FilesLoaded: { files: Schema.Array(StagedFile) },
  SamplePicked: {},
  SampleStaged: {
    id: Schema.NullOr(Schema.String),
    error: Schema.NullOr(Schema.String),
  },
  ActionClicked: { action: Schema.String },
  ActionsChanged: { actions: Schema.Array(Action) },
  StatusChanged: { text: Schema.String, tone: Schema.Literals(["idle", "busy", "done", "error"]) },
  OutputsReady: { blocks: Schema.Array(Schema.Unknown) },
  NoticeDismiss: {},
})
type Message = typeof Message.Type

type WorkspaceChild = Component.Component<
  "WorkspaceHost",
  WorkspaceComponentProps,
  unknown,
  never,
  WorkspaceComponentEvent
>

const outputKey = (name: string, mime: string, size: number): string =>
  `${name}\u0000${mime}\u0000${size}`

const disposeOutputUrls = (urls: Readonly<Record<string, string>>): void => {
  for (const url of Object.values(urls)) releasePreviewUrl(url)
}

const outputUrlsFor = (blocks: ReadonlyArray<Block>): Readonly<Record<string, string>> => {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return {}
  const urls: Record<string, string> = {}
  for (const block of blocks) {
    if (block.kind !== "file" || !(block.data instanceof Blob)) continue
    urls[outputKey(block.name, block.mime, block.data.size)] = URL.createObjectURL(block.data)
  }
  return urls
}

const toneFor = (tone: WorkspaceStatusTone): "idle" | "run" | "done" | "warn" => {
  switch (tone) {
    case "busy":
      return "run"
    case "done":
      return "done"
    case "error":
      return "warn"
    default:
      return "idle"
  }
}

const acceptProps = (accepts: WorkspaceDefinition<Fields>["meta"]["accepts"]) => {
  if (accepts === undefined) return undefined
  const accept = [...accepts.mimes, ...accepts.extensions]
  const multiple = (accepts.max ?? (accepts.multiple ? 2 : 1)) > 1
  return { ...(accept.length === 0 ? {} : { accept }), multiple }
}

const idFor = (staged: Props["staged"]): string[] => staged.map((file) => file.id)

const maxFiles = (accepts: WorkspaceDefinition<Fields>["meta"]["accepts"]): number =>
  accepts === undefined
    ? 0
    : Math.max(1, accepts.max ?? (accepts.multiple ? Number.POSITIVE_INFINITY : 1))

const buildWorkspaceHost = (
  definition: WorkspaceDefinition<Fields>,
  pageSlug: string,
  options: WorkspaceHostOptions,
) => {
  const meta = definition.meta
  const preset = meta.presets.find((candidate) => candidate.slug === pageSlug) ?? meta.presets[0]
  if (preset === undefined) throw new Error(`The workspace ${pageSlug} has no preset.`)
  const presetSlug = preset.slug
  const values = rawValues(meta.fields, {
    ...preset.defaults,
    ...preset.locked,
  })
  const tool = options.tool ?? getTool(pageSlug)

  const WorkspaceChildView = Component.lazy(`Workspace:${pageSlug}`, async () => {
    const module = await definition.component()
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the toolkit keeps the component opaque
    return module.default as unknown as WorkspaceChild
  })

  const WorkspaceHostView = Html.component({
    name: "WorkspaceHost",
    props: Props,
    model: Model,
    message: Message,
  }).make({
    init: ($) => ({
      files: [],
      loading: false,
      stagedKey: "",
      actions: [],
      status: {
        text:
          $.props.staged.length > 0
            ? "Reading file"
            : meta.accepts === undefined
              ? "Ready"
              : `Add ${acceptLabel(meta.accepts)} to start`,
        tone: "idle" as const,
      },
      outputs: [],
      outputUrls: {},
      notice: null,
      invoke: null,
      nonce: 0,
    }),
    subscriptions: ({ model, props }) => {
      const key = idFor(props.staged).join(",")
      if (key.length === 0 || key === model.stagedKey || model.loading) return []
      return [
        Subscription.make("staged-files", key, () =>
          Stream.make(Message.StagedChanged({ ids: idFor(props.staged), key })),
        ),
      ]
    },
    update: ($, message) => {
      const load = (model: Model, ids: ReadonlyArray<string>, key?: string) => {
        const take = ids.slice(0, maxFiles(meta.accepts))
        if (take.length === 0) {
          disposeOutputUrls(model.outputUrls)
          return $.set({
            ...model,
            files: [],
            loading: false,
            actions: [],
            status: {
              text:
                meta.accepts === undefined ? "Ready" : `Add ${acceptLabel(meta.accepts)} to start`,
              tone: "idle" as const,
            },
            outputs: [],
            outputUrls: {},
            invoke: null,
            notice:
              meta.accepts === undefined ? "This workspace does not take files." : model.notice,
            ...(key === undefined ? {} : { stagedKey: key }),
          })
        }
        disposeOutputUrls(model.outputUrls)
        return $.set({
          ...model,
          loading: true,
          actions: [],
          status: { text: "Reading file", tone: "busy" as const },
          outputs: [],
          outputUrls: {},
          invoke: null,
          notice:
            ids.length > take.length
              ? `This workspace takes ${take.length === 1 ? "one file" : `at most ${take.length} files`} at a time. Using ${take.length}.`
              : null,
          ...(key === undefined ? {} : { stagedKey: key }),
        }).run(
          LoadWorkspaceFiles.make({ ids: [...take] }).pipe(
            Command.map((files) => Message.FilesLoaded({ files: [...files] })),
          ),
        )
      }

      switch (message._tag) {
        case "StagedChanged":
          return load($.model, message.ids, message.key)
        case "FilesPicked": {
          if (meta.accepts === undefined) {
            return { ...$.model, notice: "This workspace does not take files." }
          }
          const matching = message.files.filter((file) =>
            matchesJobFile(meta.accepts!, { name: file.name, mime: file.type }),
          )
          if (matching.length === 0) {
            return {
              ...$.model,
              notice: `Choose ${acceptLabel(meta.accepts)} to open this workspace.`,
            }
          }
          return $.run(
            StageFiles.make({ files: [...matching] }).pipe(
              Command.map((files) => Message.FilesStaged({ ids: files.map((file) => file.id) })),
            ),
          )
        }
        case "FilesRejected":
          return { ...$.model, notice: message.reason }
        case "FilesStaged":
          return load($.model, message.ids)
        case "FilesLoaded": {
          disposeOutputUrls($.model.outputUrls)
          const empty = message.files.length === 0
          return {
            ...$.model,
            files: [...message.files],
            loading: false,
            actions: empty ? [] : $.model.actions,
            status: empty
              ? {
                  text:
                    meta.accepts === undefined
                      ? "Ready"
                      : `Add ${acceptLabel(meta.accepts)} to start`,
                  tone: "idle" as const,
                }
              : $.model.status,
            notice: empty ? "That file is no longer available. Choose it again." : $.model.notice,
            outputs: [],
            outputUrls: {},
            invoke: null,
          }
        }
        case "SamplePicked": {
          if (meta.sample === undefined) return $.model
          return $.run(
            StageSample.make({ kind: meta.sample }).pipe(
              Command.map((result) =>
                Message.SampleStaged({
                  id: result.file?.id ?? null,
                  error: result.error ?? null,
                }),
              ),
            ),
          )
        }
        case "SampleStaged":
          return message.id === null
            ? { ...$.model, notice: message.error ?? "The sample could not be built." }
            : load($.model, [message.id])
        case "ActionClicked": {
          const action = $.model.actions.find((candidate) => candidate.id === message.action)
          if (action === undefined || action.disabledReason !== undefined) return $.model
          const nonce = $.model.nonce + 1
          return {
            ...$.model,
            nonce,
            invoke: { action: action.id, nonce },
          }
        }
        case "ActionsChanged":
          return { ...$.model, actions: [...message.actions] }
        case "StatusChanged":
          return {
            ...$.model,
            status: { text: message.text, tone: message.tone },
          }
        case "OutputsReady": {
          disposeOutputUrls($.model.outputUrls)
          const blocks = message.blocks as ReadonlyArray<Block>
          return {
            ...$.model,
            outputs: [...blocks],
            outputUrls: outputUrlsFor(blocks),
          }
        }
        case "NoticeDismiss":
          return { ...$.model, notice: null }
        default:
          return $.model
      }
    },
    view: (h, model) => {
      const status: WorkspaceStatus = model.status
      const running = model.loading
      const accept = acceptProps(meta.accepts)

      const headerActions =
        model.actions.length === 0
          ? undefined
          : h.div.class("flex items-center gap-1.5").children(
              ...model.actions.map((action) =>
                h.span
                  .key(action.id)
                  .attr("title", action.disabledReason ?? "")
                  .children(
                    Button(h, {
                      variant: action.primary === true ? "primary" : "secondary",
                      size: "lg",
                      shape: "compact",
                      props: { disabled: action.disabledReason !== undefined || running },
                      onPress: Message.ActionClicked({ action: action.id }),
                    })
                      .attr("data-testid", `workspace-action-${action.id}`)
                      .children(action.label),
                  ),
              ),
            )

      const header =
        tool === undefined
          ? h.header
              .class(
                "tool-header sticky top-14 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-md lg:top-0",
              )
              .attr("data-testid", "tool-header")
              .children(
                h.div
                  .class("flex min-h-14 items-center gap-3 px-4 py-1.5 sm:px-6")
                  .children(
                    h.span
                      .class(
                        "grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-surface text-ink-2",
                      )
                      .children(Icon(h, meta.icon, "size-5")),
                    h.div
                      .class("flex min-w-0 flex-1 flex-col")
                      .children(
                        h.span
                          .class(
                            "truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3",
                          )
                          .children("Workspace"),
                        h.h1
                          .class(
                            "m-0 truncate text-xl font-semibold leading-tight tracking-tight text-ink",
                          )
                          .children(preset.name),
                      ),
                    headerActions ?? h.span.class("hidden"),
                  ),
              )
          : ToolHeader(h, {
              tool,
              favorite: h.props.favorite,
              statusLabel: status.text,
              actions: headerActions,
            })

      const notice =
        model.notice === null
          ? null
          : h.p
              .class(
                "m-0 flex flex-wrap items-center gap-2 rounded-[var(--radius-field)] border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-ink-2",
              )
              .attr("role", "status")
              .attr("data-testid", "workspace-notice")
              .children(
                model.notice,
                h.button
                  .class("text-xs font-medium text-accent underline-offset-2 hover:underline")
                  .attr("type", "button")
                  .on("click", Message.NoticeDismiss())
                  .children("Dismiss"),
              )

      const chooseFiles = () =>
        FileDrop(h, {
          key: "workspace-choose",
          props: { ...accept, disabled: running },
          onEmit: {
            Picked: ({ files }) => Message.FilesPicked({ files: [...files] }),
            Rejected: ({ reason }) => Message.FilesRejected({ reason }),
          },
          view: (drop) =>
            drop
              .trigger(
                Button(h, {
                  variant: "primary",
                  size: "lg",
                  shape: "compact",
                }),
              )
              .attr("data-testid", "workspace-choose-files")
              .children("Choose a file"),
        })

      const empty =
        meta.accepts === undefined
          ? h.section
              .class(
                "flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 py-10 text-center shadow-card",
              )
              .attr("data-testid", "workspace-empty")
              .children(
                h.h2
                  .class("m-0 text-xl font-semibold tracking-tight text-ink")
                  .children(preset.name),
                h.p
                  .class("m-0 text-sm text-ink-3")
                  .children("This workspace does not need a file to start."),
              )
          : h.section
              .class(
                "flex flex-col items-center gap-4 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 py-10 text-center shadow-card",
              )
              .attr("data-testid", "workspace-empty")
              .attr("tabindex", "0")
              .on("paste", ({ files }) =>
                files.length > 0 ? Message.FilesPicked({ files: [...files] }) : undefined,
              )
              .children(
                h.span
                  .class(
                    "grid size-12 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card text-ink-2",
                  )
                  .children(Icon(h, meta.icon, "size-6")),
                h.div
                  .class("flex flex-col gap-1")
                  .children(
                    h.h2
                      .class("m-0 text-xl font-semibold tracking-tight text-ink")
                      .children(`Drop ${acceptLabel(meta.accepts)} to start`),
                    h.p.class("m-0 text-sm text-ink-3").children(fileTypeLabel(meta.accepts)),
                  ),
                h.div.class("flex flex-wrap items-center justify-center gap-2").children(
                  chooseFiles(),
                  meta.sample === undefined
                    ? null
                    : Button(h, {
                        variant: "secondary",
                        size: "lg",
                        shape: "compact",
                        props: { disabled: running },
                        onPress: Message.SamplePicked(),
                      })
                        .attr("data-testid", "workspace-sample")
                        .children("Try a sample"),
                ),
                h.p.class("m-0 text-xs text-ink-3").children("or paste ⌘V"),
              )

      const loading = model.loading
        ? h.div
            .class(
              "flex items-center gap-3 rounded-[var(--radius-card)] border border-hairline bg-card px-4 py-3 shadow-card",
            )
            .attr("data-testid", "workspace-loading")
            .attr("role", "status")
            .children(
              h.span
                .class(
                  "size-4 animate-spin rounded-full border-2 border-hairline-2 border-t-accent",
                )
                .attr("aria-hidden", "true"),
              h.p.class("m-0 text-sm text-ink-2").children("Reading the file in this tab…"),
            )
        : null

      const child =
        model.files.length === 0
          ? null
          : WorkspaceChildView(h, {
              key: model.files.map((file) => file.id).join(","),
              props: {
                presetSlug,
                values,
                staged: model.files,
                invoke: model.invoke,
              },
              onEmit: {
                ActionsChanged: ({ actions }) => Message.ActionsChanged({ actions: [...actions] }),
                StatusChanged: ({ text, tone }) => Message.StatusChanged({ text, tone }),
                OutputsReady: ({ blocks }) => Message.OutputsReady({ blocks: [...blocks] }),
              },
              fallback: () =>
                h.p.class("m-0 text-sm text-ink-3").children(`Opening ${preset.name}…`),
            })

      const result =
        model.outputs.length === 0
          ? null
          : h.section
              .class("flex flex-col gap-3")
              .attr("data-testid", "workspace-result")
              .children(
                h.h2.class("m-0 text-base font-semibold text-ink").children("Output"),
                ResultBlocks(
                  h,
                  { blocks: model.outputs as ReadonlyArray<Block> },
                  {
                    fileUrl: (block) =>
                      model.outputUrls[outputKey(block.name, block.mime, block.data.size)],
                  },
                ),
              )

      return h.div.class("workspace-host").children(
        header,
        h.div
          .class("tool-workspace mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6")
          .attr("data-testid", "tool-workspace")
          .attr("data-workspace-host", pageSlug)
          .children(
            h.div.class("flex flex-col gap-4").children(empty, loading, notice, child, result),
          ),
        StatusLine(h, { label: status.text, tone: toneFor(status.tone) }),
      )
    },
  })

  return Component.provide(WorkspaceHostView, LoadWorkspaceFiles.layer)
}

export const makeWorkspaceHost = (
  definition: WorkspaceDefinition<Fields>,
  pageSlug: string,
  options: WorkspaceHostOptions = {},
) => buildWorkspaceHost(definition, pageSlug, options)
