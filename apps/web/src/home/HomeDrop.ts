import { ByteSize, Effect, Layer, Schema } from "effect"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { FileDrop, type FileDropRejectReason } from "effect/ui/kit"
import { Html } from "effect/ui/html"
import { WorkspaceFile } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { MagicSniffer, ToolMatcher } from "@liteutils/services"
import { StageFiles } from "../commands/StageFiles.ts"
import { CreateStack, CreateStackResult } from "../commands/StackCreate.ts"
import { FolderPick } from "../files/FolderPick.ts"
import { AppRoute } from "../routes.ts"
import {
  DEFAULT_STACK_DELIVERY,
  stackNameFor,
  stackStepFor,
  suggestionLabel,
} from "../stacks/entry.ts"
import { HOME_SUGGESTION_LIMIT } from "./matching.ts"

const FileSchema = Schema.declare(
  (value): value is File => typeof File === "function" && value instanceof File,
  { expected: "File" },
)

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})

const Message = UiSchema.TaggedEnum({
  PickedFiles: { files: Schema.Array(FileSchema) },
  RejectedFiles: { reason: Schema.String },
  FilesStaged: { files: Schema.Array(WorkspaceFile) },
  Suggested: { suggestions: Schema.Array(Schema.String) },
  SuggestionChosen: { slug: Schema.String },
  StackCreated: { result: CreateStackResult },
})

const Events = UiSchema.TaggedEnum({
  Staged: { files: Schema.Array(StagedFile) },
  Chosen: { slug: Schema.String },
  Rejected: { reason: Schema.String },
})

const Model = Schema.Struct({
  names: Schema.Array(Schema.String),
  status: Schema.Literals(["idle", "reading", "ready"]),
  suggestions: Schema.Array(Schema.String),
  staged: Schema.Array(StagedFile),
  creating: Schema.Boolean,
  notice: Schema.NullOr(Schema.String),
})

/**
 * Sniffing and matching happen in the browser, against the eager index only.
 * The command is local to the home chunk so the shell entry never carries it.
 */
class SuggestTools extends Command.Service<SuggestTools>()("@liteutils/web/SuggestTools", {
  args: { files: Schema.Array(FileSchema) },
  success: Schema.Struct({ suggestions: Schema.Array(Schema.String) }),
}) {}

const SuggestToolsLive = SuggestTools.toLayer(
  Effect.gen(function* () {
    const sniffer = yield* MagicSniffer
    const matcher = yield* ToolMatcher
    return ({ files }) =>
      Effect.gen(function* () {
        const mimes = yield* Effect.forEach(
          files,
          (file) =>
            sniffer.detectMime(file).pipe(
              Effect.map((detected) => detected.detectedMime),
              Effect.orElseSucceed(() =>
                file.type.length > 0 ? file.type : "application/octet-stream",
              ),
            ),
          { concurrency: "unbounded" },
        )
        const suggestions = yield* matcher.suggest(mimes)
        return { suggestions: [...suggestions].slice(0, HOME_SUGGESTION_LIMIT) }
      })
  }),
)

const rejectionMessage = (reason: string): string =>
  reason === "too-many-files"
    ? "Drop one file at a time here, or choose one file from the picker."
    : reason === "file-too-large"
      ? "That file is larger than the 512 MiB home drop limit."
      : "That file type could not be read here."

const fileLabel = (names: ReadonlyArray<string>): string => {
  if (names.length === 0) return ""
  if (names.length === 1) return names[0] ?? ""
  return `${names.length} files · ${names.slice(0, 2).join(", ")}${names.length > 2 ? "…" : ""}`
}

const suggestionsView = <Msg>(
  h: Html.H<Msg>,
  model: typeof Model.Type,
  onChoose: (slug: string) => NoInfer<Msg>,
) => {
  if (model.status === "idle") return null
  if (model.status === "reading" || model.staged.length === 0) {
    return h.p
      .class("m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3")
      .attr("role", "status")
      .children("Reading the file locally…")
  }
  if (model.suggestions.length === 0) {
    return h.p
      .class("m-0 text-sm text-ink-3")
      .attr("role", "status")
      .children(
        "No tool matched this file yet. ",
        h.a
          .class("font-medium text-accent no-underline hover:underline")
          .attr("href", "/tools")
          .children("Browse all tools"),
      )
  }
  const count = model.staged.length
  return h.div.class("flex flex-col gap-2").children(
    h.p
      .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3")
      .children(
        count > 1
          ? `Run on many files · ${count} files`
          : `Open with${model.names.length > 1 ? ` · ${model.names.length} files` : ""}`,
      ),
    h.div.class("flex flex-wrap gap-2").children(
      ...model.suggestions.flatMap((slug) => {
        const tool = getTool(slug)
        if (tool === undefined) return []
        return [
          h.button
            .key(slug)
            .class(
              Html.classNames(
                "flex min-h-11 items-center gap-2 rounded-[var(--radius-field)]",
                "border border-hairline bg-card px-3 text-sm font-medium text-ink-2",
                "transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink",
                "disabled:cursor-not-allowed disabled:opacity-50",
              ),
            )
            .attr("type", "button")
            .attr("data-home-suggestion", slug)
            .attr("disabled", model.creating ? "" : undefined)
            .on("click", onChoose(slug))
            .children(
              suggestionLabel(tool, count),
              h.span.class("text-ink-4").children(count > 1 ? "↗" : "→"),
            ),
        ]
      }),
    ),
    count > 1
      ? h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            model.creating
              ? "Starting the stack…"
              : "Choosing a tool opens it with these files; chainable tools continue as a background stack.",
          )
      : null,
  )
}

const HomeDropView = Html.component({
  name: "HomeDrop",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: () => ({
    names: [],
    status: "idle",
    suggestions: [],
    staged: [],
    creating: false,
    notice: null,
  }),
  update: ($, message) => {
    switch (message._tag) {
      case "PickedFiles": {
        if (message.files.length === 0) return $.model
        const files = [...message.files]
        return $.set({
          names: files.map((file) => file.name),
          status: "reading",
          suggestions: [],
          staged: [],
          creating: false,
          notice: null,
        }).run(
          StageFiles.make({ files }).pipe(
            Command.map((staged) => Message.FilesStaged({ files: [...staged] })),
          ),
          SuggestTools.make({ files }).pipe(
            Command.map((result) => Message.Suggested({ suggestions: [...result.suggestions] })),
          ),
        )
      }
      case "RejectedFiles": {
        const notice = rejectionMessage(message.reason)
        return $.set({
          ...$.model,
          names: [],
          status: "idle",
          suggestions: [],
          staged: [],
          creating: false,
          notice,
        }).emit(Events.Rejected({ reason: notice }))
      }
      case "FilesStaged":
        return $.set({
          ...$.model,
          staged: message.files.map((file) => ({
            id: file.id,
            name: file.name,
            size: file.size,
          })),
        }).emit(
          Events.Staged({
            files: message.files.map((file) => ({
              id: file.id,
              name: file.name,
              size: file.size,
            })),
          }),
        )
      case "Suggested":
        return {
          ...$.model,
          status: "ready",
          suggestions: message.suggestions,
        }
      case "SuggestionChosen": {
        const tool = getTool(message.slug)
        const count = $.model.staged.length
        if (tool === undefined) return $.model
        // A non-chainable tool cannot become a stack. Open its page with the
        // files staged instead; a native multi-file job handles them there.
        if (count <= 1 || tool.io === null) return $.emit(Events.Chosen({ slug: message.slug }))
        return $.set({ ...$.model, creating: true, notice: null }).run(
          CreateStack.make({
            name: stackNameFor(tool.name, count),
            source: {
              type: "tool",
              step: stackStepFor({
                tool: tool.slug,
                impl: tool.impl,
                values: {},
              }),
            },
            delivery: DEFAULT_STACK_DELIVERY,
            fanIn: "stop",
            storage: "files",
            items: $.model.staged.map((file) => ({ id: file.id })),
          }).pipe(Command.map((result) => Message.StackCreated({ result }))),
        )
      }
      case "StackCreated": {
        if (!message.result.ok || message.result.id === null) {
          return {
            ...$.model,
            creating: false,
            notice: message.result.message,
          }
        }
        return $.run(
          Router.Push.make({
            route: AppRoute.StackDetail({ params: { id: message.result.id } }),
          }).pipe(Command.asNoop),
        )
      }
      default:
        return $.model
    }
  },
  view: (h, model) =>
    FileDrop(h, {
      props: {
        multiple: true,
        maxSize: ByteSize.mebibytes(512),
      },
      onEmit: {
        Picked: ({ files }) => Message.PickedFiles({ files: [...files] }),
        Rejected: ({ reason }) =>
          Message.RejectedFiles({ reason: reason satisfies FileDropRejectReason }),
      },
      view: (drop) =>
        drop
          .root(h.section)
          .class(
            Html.classNames(
              "home-drop flex flex-col gap-4 rounded-[var(--radius-card)] border border-dashed",
              "border-hairline-2 bg-card-2 p-4 sm:p-5",
              "data-[drag-over=true]:border-accent data-[drag-over=true]:bg-accent-soft",
            ),
          )
          .attr("data-testid", "home-drop")
          .attr("tabindex", "0")
          .attr("aria-label", "Universal file drop")
          .on(
            "paste",
            ({ files }) =>
              files.length === 0 ? undefined : Message.PickedFiles({ files: [...files] }),
            { preventDefault: true },
          )
          .children(
            h.div
              .class("flex flex-col gap-1")
              .children(
                h.p
                  .class(
                    "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-3",
                  )
                  .children("Universal drop"),
                h.h2
                  .class("m-0 text-xl font-semibold tracking-tight text-ink")
                  .children("Drop any file"),
                h.p
                  .class("m-0 max-w-[62ch] text-sm leading-relaxed text-ink-2")
                  .children(
                    "We read the first bytes here and suggest the tools that fit. Nothing is uploaded, and the file is staged only in this tab.",
                  ),
              ),
            h.div.class("flex flex-col gap-3 sm:flex-row sm:items-center").children(
              drop
                .trigger(h.button)
                .class(
                  Html.classNames(
                    "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-field)]",
                    "border border-hairline bg-card px-4 text-sm font-medium text-ink-2",
                    "transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink",
                  ),
                )
                .attr("data-testid", "home-drop-trigger")
                .children(h.span.attr("aria-hidden", "true").children("↓"), "Choose files"),
              FolderPick(h, {
                label: "Choose a folder",
                testId: "home-folder-input",
                disabled: model.creating,
                onFiles: (files) => Message.PickedFiles({ files: [...files] }),
              }),
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children("or focus this card and paste with ⌘V / Ctrl+V"),
            ),
            model.names.length === 0
              ? null
              : h.p
                  .class("m-0 truncate font-mono text-[11px] text-ink-3")
                  .children(fileLabel(model.names)),
            model.notice === null
              ? null
              : h.p
                  .class(
                    "m-0 rounded-[var(--radius-field)] border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-ink-2",
                  )
                  .attr("role", "alert")
                  .children(model.notice),
            suggestionsView(h, model, (slug) => Message.SuggestionChosen({ slug })),
          ),
    }),
})

/** The home drop card, with its sniff/match command kept in this chunk. */
export const HomeDrop = Component.provide(HomeDropView, () =>
  Layer.mergeAll(SuggestToolsLive, CreateStack.layer),
)
