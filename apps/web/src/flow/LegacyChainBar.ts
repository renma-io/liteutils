import { Effect, Schema, Stream } from "effect"
import { Command, Router, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { WorkspaceFile } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { StageFiles } from "../commands/StageFiles.ts"
import { AppRoute } from "../routes.ts"
import { ChainBar } from "./ChainBar.ts"
import {
  chainFilesFromWorkspace,
  chainHandoffFor,
  chainOutputFormat,
  chainStepInput,
  chooseChainTarget,
  ensureChainCurrent,
  saveChainAsRecipe,
} from "./chainSession.ts"
import {
  CHAIN_FILES_EVENT,
  adoptChainFiles,
  adoptChainText,
  chainSeedFor,
  consumeChainStaged,
} from "./chainStorage.ts"

const Props = Schema.Struct({ slug: Schema.String })
const Model = Schema.Struct({ note: Schema.NullOr(Schema.String) })

const Message = UiSchema.TaggedEnum({
  Mounted: {},
  Choose: { slug: Schema.String },
  FilesStaged: { target: Schema.String, files: Schema.Array(WorkspaceFile) },
  Saved: { message: Schema.String },
})

const textOf = (slug: string): Readonly<Record<string, string>> => {
  if (typeof document === "undefined") return {}
  const tool = getTool(slug)
  const values: Record<string, string> = {}
  for (const field of tool?.fields ?? []) {
    const label = [...document.querySelectorAll("label")].find(
      (candidate) => (candidate.textContent ?? "").trim() === field.label,
    )
    const control = label?.parentElement?.querySelector("input, select, textarea")
    if (
      control instanceof HTMLInputElement ||
      control instanceof HTMLSelectElement ||
      control instanceof HTMLTextAreaElement
    ) {
      values[field.id] = control.value
    }
  }
  return values
}

const resultText = (): string => {
  if (typeof document === "undefined") return ""
  const result = document.querySelector('[data-testid="tool-result"]')
  if (result === null) return ""
  const pres = [...result.querySelectorAll("pre")]
  return pres.at(-1)?.textContent ?? ""
}

const applyText = (text: string): void => {
  if (typeof document === "undefined" || text.length === 0) return
  let attempts = 0
  const apply = (): void => {
    const area = document.querySelector("#tool-text-input")
    if (!(area instanceof HTMLTextAreaElement)) {
      // The frozen frame loads in its own lazy chunk; a reload can mount this
      // bridge before the textarea exists.
      if (attempts < 20) {
        attempts += 1
        setTimeout(apply, 50)
      }
      return
    }
    if (area.value === text) return
    area.value = text
    area.dispatchEvent(new Event("input", { bubbles: true }))
  }
  apply()
}

const dispatchFiles = (slug: string, files: ReadonlyArray<WorkspaceFile>): void => {
  if (typeof document === "undefined") return
  document.dispatchEvent(
    new CustomEvent(CHAIN_FILES_EVENT, {
      detail: { slug, files: files.map((file) => ({ ...file })) },
    }),
  )
}

/**
 * The chain bar for the frozen legacy workbench. It reads the result and the
 * options from the rendered page (the frame is frozen for Phase 9), stages the
 * handoff through the shared session, and restores text into the primary pane
 * after a navigation or a reload.
 */
export const LegacyChainBar = Html.component({
  name: "LegacyChainBar",
  props: Props,
  model: Model,
  message: Message,
}).make({
  init: () => ({ note: null }),
  update: ($, message) => {
    switch (message._tag) {
      case "Mounted":
        return $.model
      case "Choose": {
        const entry = getTool($.props.slug)
        if (entry === undefined) return { ...$.model, note: "This tool is not in the index." }
        const target = getTool(message.slug)
        if (target === undefined) {
          return { ...$.model, note: "That next tool is not available." }
        }
        const input = resultText()
        const from = chainStepInput(entry, textOf($.props.slug), 1)
        ensureChainCurrent(from)
        const result = { blocks: [], primaryText: input }
        const handoff = chainHandoffFor(message.slug, result, chainOutputFormat(entry, "text"))
        if (!handoff.ok) return { ...$.model, note: handoff.message }
        if (handoff.type === "text") {
          const pushed = chooseChainTarget(from, message.slug, handoff.staged)
          if (!pushed.ok) return { ...$.model, note: pushed.message }
          return $.set({ ...$.model, note: null }).run(
            Router.Push.make({
              route: AppRoute.Tool({ params: { slug: message.slug } }),
            }).pipe(Command.asNoop),
          )
        }
        return $.set({ ...$.model, note: null }).run(
          StageFiles.make({ files: [...handoff.files] }).pipe(
            Command.map((files) =>
              Message.FilesStaged({
                target: message.slug,
                files: files.map((file) => ({ ...file })),
              }),
            ),
          ),
        )
      }
      case "FilesStaged": {
        const entry = getTool($.props.slug)
        if (entry === undefined) return { ...$.model, note: "This tool is not in the index." }
        const from = chainStepInput(entry, textOf($.props.slug), 1)
        ensureChainCurrent(from)
        const pushed = chooseChainTarget(from, message.target, {
          type: "files",
          files: chainFilesFromWorkspace(message.files),
        })
        if (!pushed.ok) return { ...$.model, note: pushed.message }
        return $.set({ ...$.model, note: null }).run(
          Router.Push.make({
            route: AppRoute.Tool({ params: { slug: message.target } }),
          }).pipe(Command.asNoop),
        )
      }
      case "Saved":
        return { ...$.model, note: message.message }
    }
  },
  subscriptions: ({ props }) => [
    Subscription.make("legacy-chain-mounted", 0, () =>
      Stream.fromEffect(
        Effect.delay(
          Effect.sync(() => {
            const seed = chainSeedFor(props.slug)
            if (seed !== null) {
              const stagedText =
                seed.staged !== null && seed.staged.type === "text" ? seed.staged.text : null
              if (stagedText !== null) {
                adoptChainText(props.slug, stagedText)
                applyText(stagedText)
              } else if (seed.text !== null) {
                applyText(seed.text)
              }
              if (seed.staged !== null && seed.staged.type === "files") {
                adoptChainFiles(props.slug, seed.staged.files)
                dispatchFiles(props.slug, seed.staged.files)
              }
              consumeChainStaged(props.slug)
            }
            return Message.Mounted()
          }),
          "50 millis",
        ),
      ),
    ),
  ],
  view: (h, model) => {
    const entry = getTool(h.props.slug)
    return h.div.class("flex flex-col gap-2").children(
      ChainBar(h, {
        current: h.props.slug,
        out: entry?.io?.out ?? null,
        onChoose: (slug) => Message.Choose({ slug }),
        onSave: () => {
          const current = getTool(h.props.slug)
          if (current === undefined)
            return Message.Saved({ message: "This tool is not in the index." })
          ensureChainCurrent(chainStepInput(current, textOf(h.props.slug), 1))
          const saved = saveChainAsRecipe()
          return Message.Saved({ message: saved.message })
        },
        note: model.note,
      }),
    )
  },
})
