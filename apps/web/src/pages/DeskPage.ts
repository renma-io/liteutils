import { Command, Component, Router, UiSchema } from "effect/ui"
import { ByteSize, Layer, Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button, FileDrop } from "effect/ui/kit"
import { getTool, TOOL_MANIFESTS } from "@liteutils/tools-catalog"
import {
  DESK_QUOTA_BYTES,
  DeskEntry,
  DeskEvictResult,
  DeskPreviewResult,
  DeskSaveResult,
} from "../deskStore.ts"
import {
  DeskClear,
  DeskDelete,
  DeskDownload,
  DeskEvict,
  DeskList,
  DeskPin,
  DeskPreview,
  DeskPreviewClose,
  DeskRename,
  DeskSave,
  DeskStageMany,
  DeskStageManyResult,
} from "../commands/Desk.ts"
import { CreateStack, CreateStackResult } from "../commands/StackCreate.ts"
import { HistoryClear, HistoryList, HistoryRecordFile } from "../commands/History.ts"
import { HistoryState } from "../historyStore.ts"
import { AppRoute } from "../routes.ts"
import {
  DEFAULT_STACK_DELIVERY,
  stackNameFor,
  stackStepFor,
  suggestionLabel,
} from "../stacks/entry.ts"
import { toolsForFiles } from "../stacks/toolFit.ts"

const Model = Schema.Struct({
  entries: Schema.Array(DeskEntry),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  notice: Schema.NullOr(Schema.String),
  renamingId: Schema.NullOr(Schema.String),
  renameValue: Schema.String,
  clearArmed: Schema.Boolean,
  history: HistoryState,
  preview: Schema.NullOr(DeskPreviewResult),
  selected: Schema.Array(Schema.String),
  runOpen: Schema.Boolean,
  runTool: Schema.NullOr(Schema.String),
  creatingStack: Schema.Boolean,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  DeskLoaded: { entries: Schema.Array(DeskEntry) },
  HistoryLoaded: { history: HistoryState },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesRejected: { reason: Schema.String },
  SelectionChanged: { id: Schema.String, selected: Schema.Boolean },
  SelectionCleared: {},
  RunPaletteOpened: {},
  RunPaletteClosed: {},
  RunTool: { slug: Schema.String },
  DeskStagedForStack: { result: DeskStageManyResult },
  StackCreated: { result: CreateStackResult },
  Saved: { result: DeskSaveResult },
  SavedFailed: {},
  ReloadRequested: {},
  Delete: { id: Schema.String },
  Download: { id: Schema.String },
  Preview: { id: Schema.String },
  PreviewReady: { preview: DeskPreviewResult },
  PreviewClose: {},
  RenameStart: { id: Schema.String, name: Schema.String },
  RenameChanged: { value: Schema.String },
  RenameCommit: { id: Schema.String },
  RenameCancel: {},
  Pin: { id: Schema.String, pinned: Schema.Boolean },
  Evict: {},
  Evicted: { result: DeskEvictResult },
  ClearArmed: {},
  ClearCommit: {},
  ClearCancel: {},
  ClearHistory: {},
})
type Message = typeof Message.Type

const emptyHistory: HistoryState = { tools: [], files: [] }

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const formatTime = (value: number): string =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value)

const formatRelative = (value: number): string => {
  const minutes = Math.max(0, Math.floor((Date.now() - value) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? "yesterday" : `${days}d ago`
}

const rejectionMessage = (reason: string): string =>
  reason === "too-many-files"
    ? "Drop one batch at a time, or use the file button to choose several."
    : reason === "invalid-type"
      ? "That file type is not accepted by the Desk."
      : reason === "file-too-large"
        ? `A file is larger than the ${formatBytes(DESK_QUOTA_BYTES)} Desk budget.`
        : "That drop could not be accepted."

const reload = (): ReturnType<typeof Message.ReloadRequested> => Message.ReloadRequested()
const historyLoaded = (history: HistoryState) => Message.HistoryLoaded({ history })
const deskLoaded = (entries: ReadonlyArray<DeskEntry>) => Message.DeskLoaded({ entries })

export const DeskPageView = Html.component({
  name: "DeskPage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: ($) =>
    $.set({
      entries: [],
      busy: true,
      error: null,
      notice: null,
      renamingId: null,
      renameValue: "",
      clearArmed: false,
      history: emptyHistory,
      preview: null,
      selected: [],
      runOpen: false,
      runTool: null,
      creatingStack: false,
    }).run(
      DeskList.make({}).pipe(Command.map((entries) => deskLoaded(entries))),
      HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
    ),
  update: ($, message) => {
    switch (message._tag) {
      case "DeskLoaded":
        return {
          ...$.model,
          entries: [...message.entries],
          busy: false,
          selected: $.model.selected.filter((id) =>
            message.entries.some((entry) => entry.id === id),
          ),
        }
      case "HistoryLoaded":
        return { ...$.model, history: message.history }
      case "SelectionChanged": {
        const selected = message.selected
          ? [...new Set([...$.model.selected, message.id])]
          : $.model.selected.filter((id) => id !== message.id)
        return { ...$.model, selected }
      }
      case "SelectionCleared":
        return { ...$.model, selected: [], runOpen: false }
      case "RunPaletteOpened":
        return { ...$.model, runOpen: true, error: null }
      case "RunPaletteClosed":
        return { ...$.model, runOpen: false }
      case "RunTool": {
        const tool = getTool(message.slug)
        const selected = $.model.entries.filter((entry) => $.model.selected.includes(entry.id))
        if (tool === undefined || selected.length === 0) {
          return { ...$.model, runOpen: false }
        }
        return $.set({
          ...$.model,
          runOpen: false,
          runTool: tool.slug,
          creatingStack: true,
          error: null,
          notice: null,
        }).run(
          DeskStageMany.make({ ids: selected.map((entry) => entry.id) }).pipe(
            Command.map((result) => Message.DeskStagedForStack({ result })),
          ),
        )
      }
      case "DeskStagedForStack": {
        const tool = getTool($.model.runTool ?? "")
        if (message.result.error !== null || message.result.files.length === 0) {
          return {
            ...$.model,
            creatingStack: false,
            runTool: null,
            error: message.result.error ?? "No Desk files were staged.",
          }
        }
        if (tool === undefined) {
          return {
            ...$.model,
            creatingStack: false,
            runTool: null,
            error: "That tool is no longer in the catalog.",
          }
        }
        return $.run(
          CreateStack.make({
            name: stackNameFor(tool.name, message.result.files.length),
            source: {
              type: "tool",
              step: stackStepFor({ tool: tool.slug, impl: tool.impl, values: {} }),
            },
            delivery: DEFAULT_STACK_DELIVERY,
            fanIn: "stop",
            storage: "files",
            items: message.result.files.map((file) => ({ id: file.id })),
          }).pipe(Command.map((result) => Message.StackCreated({ result }))),
        )
      }
      case "StackCreated": {
        if (!message.result.ok || message.result.id === null) {
          return {
            ...$.model,
            creatingStack: false,
            error: message.result.message,
          }
        }
        return $.run(
          Router.Push.make({
            route: AppRoute.StackDetail({ params: { id: message.result.id } }),
          }).pipe(Command.asNoop),
        )
      }
      case "FilesPicked":
        if (message.files.length === 0) return $.model
        return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
          DeskSave.make({ files: [...message.files] }).pipe(
            Command.map((result) => Message.Saved({ result })),
          ),
        )
      case "FilesRejected":
        return {
          ...$.model,
          busy: false,
          error: rejectionMessage(message.reason),
          notice: null,
        }
      case "Saved": {
        const result = message.result
        if (result.error !== null) {
          return { ...$.model, busy: false, error: result.error, notice: null }
        }
        const savedCount = result.entries.length
        const evictedNote =
          result.evicted === 0
            ? ""
            : ` Evicted ${result.evicted} older unpinned ${result.evicted === 1 ? "file" : "files"} to stay under the quota.`
        return $.set({
          ...$.model,
          busy: true,
          error: null,
          notice: `Saved ${savedCount} ${savedCount === 1 ? "file" : "files"} to the Desk.${evictedNote}`,
        }).run(
          DeskList.make({}).pipe(Command.map((entries) => deskLoaded(entries))),
          ...result.entries.map((entry) =>
            HistoryRecordFile.make({ id: entry.id, name: entry.name }),
          ),
          HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
        )
      }
      case "SavedFailed":
        return { ...$.model, busy: false, error: "The files could not be saved to the Desk." }
      case "ReloadRequested":
        return $.set({ ...$.model, busy: true }).run(
          DeskList.make({}).pipe(Command.map((entries) => deskLoaded(entries))),
          HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
        )
      case "Delete": {
        const closing = $.model.preview?.id === message.id ? $.model.preview : null
        return $.set({
          ...$.model,
          preview: closing === null ? $.model.preview : null,
          selected: $.model.selected.filter((id) => id !== message.id),
        }).run(
          ...(closing?.url === null || closing?.url === undefined
            ? []
            : [DeskPreviewClose.make({ url: closing.url })]),
          DeskDelete.make({ id: message.id }).pipe(Command.map(() => reload())),
        )
      }
      case "Download": {
        const entry = $.model.entries.find((candidate) => candidate.id === message.id)
        return $.run(
          DeskDownload.make({ id: message.id }),
          ...(entry === undefined
            ? []
            : [HistoryRecordFile.make({ id: entry.id, name: entry.name })]),
          HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
        )
      }
      case "Preview":
        return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
          DeskPreview.make({ id: message.id }).pipe(
            Command.map((preview) => Message.PreviewReady({ preview })),
          ),
        )
      case "PreviewReady": {
        const preview = message.preview
        if (preview.error !== null) {
          return { ...$.model, busy: false, error: preview.error, notice: null }
        }
        const entry = $.model.entries.find((candidate) => candidate.id === preview.id)
        return $.set({
          ...$.model,
          preview,
          busy: false,
          error: null,
        }).run(
          ...($.model.preview?.url === null || $.model.preview?.url === undefined
            ? []
            : [DeskPreviewClose.make({ url: $.model.preview.url })]),
          ...(entry === undefined
            ? []
            : [HistoryRecordFile.make({ id: entry.id, name: entry.name })]),
          HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
        )
      }
      case "PreviewClose":
        return $.set({ ...$.model, preview: null }).run(
          DeskPreviewClose.make({ url: $.model.preview?.url ?? null }),
        )
      case "RenameStart":
        return { ...$.model, renamingId: message.id, renameValue: message.name }
      case "RenameChanged":
        return { ...$.model, renameValue: message.value }
      case "RenameCommit":
        return $.set({ ...$.model, renamingId: null }).run(
          DeskRename.make({ id: message.id, name: $.model.renameValue }).pipe(
            Command.map(() => reload()),
          ),
        )
      case "RenameCancel":
        return { ...$.model, renamingId: null, renameValue: "" }
      case "Pin":
        return $.run(
          DeskPin.make({ id: message.id, pinned: message.pinned }).pipe(
            Command.map(() => reload()),
          ),
        )
      case "Evict":
        return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
          DeskEvict.make({}).pipe(Command.map((result) => Message.Evicted({ result }))),
        )
      case "Evicted": {
        const result = message.result
        if (result.error !== null) {
          return { ...$.model, busy: false, error: result.error, notice: null }
        }
        const notice =
          result.evicted === 0
            ? "Nothing to evict — no unpinned files are on the Desk."
            : `Removed ${result.evicted} oldest unpinned ${result.evicted === 1 ? "file" : "files"}, freeing ${formatBytes(result.freedBytes)}.`
        return $.set({
          ...$.model,
          busy: true,
          error: null,
          notice,
          preview: null,
        }).run(
          ...($.model.preview?.url === null || $.model.preview?.url === undefined
            ? []
            : [DeskPreviewClose.make({ url: $.model.preview.url })]),
          DeskList.make({}).pipe(Command.map((entries) => deskLoaded(entries))),
        )
      }
      case "ClearArmed":
        return { ...$.model, clearArmed: true }
      case "ClearCancel":
        return { ...$.model, clearArmed: false }
      case "ClearCommit":
        return $.set({
          ...$.model,
          clearArmed: false,
          preview: null,
          selected: [],
          runOpen: false,
        }).run(
          ...($.model.preview?.url === null || $.model.preview?.url === undefined
            ? []
            : [DeskPreviewClose.make({ url: $.model.preview.url })]),
          DeskClear.make({}).pipe(Command.map(() => reload())),
        )
      case "ClearHistory":
        return $.set({ ...$.model, history: emptyHistory }).run(
          HistoryClear.make({}),
          HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
        )
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const used = model.entries.reduce((total, entry) => total + entry.size, 0)
    const percent = Math.min(100, (used / DESK_QUOTA_BYTES) * 100)
    const previewEntry =
      model.preview === null
        ? undefined
        : model.entries.find((entry) => entry.id === model.preview?.id)
    const previewName = previewEntry?.name ?? "Desk file"
    const deskIds = new Set(model.entries.map((entry) => entry.id))
    const hasHistory = model.history.files.length > 0 || model.history.tools.length > 0
    const selectedEntries = model.entries.filter((entry) => model.selected.includes(entry.id))
    const selectedForTools = selectedEntries.map((entry) => ({
      name: entry.name,
      mime: entry.mime,
    }))
    const runTools =
      selectedEntries.length === 0 ? [] : toolsForFiles(TOOL_MANIFESTS, selectedForTools)

    const eyebrowClass =
      "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3"
    const smallButton =
      "inline-flex h-9 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"

    const page = h.div
      .class(
        "page desk-page flex flex-col gap-0 data-[drag-over]:outline-2 data-[drag-over]:outline-dashed data-[drag-over]:outline-accent data-[drag-over]:outline-offset-4",
      )
      .children(
        h.header
          .class("flex flex-col gap-2 border-b border-hairline pb-6")
          .children(
            h.p.class(eyebrowClass).children("The Desk"),
            h.h1
              .class("text-3xl font-semibold tracking-tight text-ink sm:text-4xl")
              .children("Files that stay put."),
            h.p
              .class("max-w-[64ch] text-base leading-relaxed text-ink-2")
              .children(
                "Drop a file here and it survives a tool switch, a reload, and a flight. The shelf lives in your browser's local storage, not on a server.",
              ),
          ),
        h.section
          .class("flex flex-wrap items-center gap-4 border-b border-hairline py-4")
          .children(
            h.label
              .class(
                "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2",
              )
              .children(
                h.span.children("Put files on the Desk"),
                h.input
                  .attr("type", "file")
                  .attr("multiple", "")
                  .attr("data-testid", "desk-file-input")
                  .class("sr-only")
                  .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
              ),
            h.p
              .class("m-0 text-sm text-ink-3")
              .children("Read locally · stored in IndexedDB + OPFS · never uploaded"),
          ),
        h.p
          .class(
            "desk-drop-hint mt-2 rounded-[var(--radius-field)] border border-dashed border-hairline bg-card-2 px-3 py-2 text-sm text-ink-3",
          )
          .children("Drop files anywhere on this page to put them on the Desk."),
        selectedEntries.length === 0
          ? null
          : h.section
              .class(
                "mt-3 flex flex-col gap-3 rounded-[var(--radius-card)] border border-accent/30 bg-accent-soft px-4 py-3 shadow-card sm:flex-row sm:items-center sm:justify-between",
              )
              .attr("data-testid", "desk-selection")
              .attr("aria-live", "polite")
              .children(
                h.div.class("flex min-w-0 flex-col gap-0.5").children(
                  h.p
                    .class("m-0 text-sm font-medium text-ink")
                    .children(
                      `${selectedEntries.length} ${selectedEntries.length === 1 ? "file" : "files"} selected`,
                    ),
                  h.p
                    .class("m-0 text-xs text-ink-3")
                    .children(
                      model.creatingStack
                        ? "Staging the selection and starting the stack…"
                        : "Run a tool on the selected files as a background stack.",
                    ),
                ),
                h.div.class("flex flex-wrap items-center gap-2").children(
                  Button(h, {
                    props: { disabled: model.creatingStack },
                    onPress: Message.RunPaletteOpened(),
                  })
                    .class(
                      "inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2 disabled:cursor-not-allowed disabled:opacity-50",
                    )
                    .attr("data-testid", "desk-run-tool")
                    .children("Run a tool…"),
                  Button(h, {
                    props: { disabled: model.creatingStack },
                    onPress: Message.SelectionCleared(),
                  })
                    .class(smallButton)
                    .children("Clear selection"),
                ),
              ),
        model.runOpen
          ? h.section
              .class(
                "mt-3 flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline-2 bg-canvas p-3 shadow-pop",
              )
              .attr("data-testid", "desk-run-palette")
              .attr("role", "dialog")
              .attr("aria-label", "Run a tool on the selected Desk files")
              .children(
                h.div.class("flex items-center justify-between gap-2").children(
                  h.div.children(
                    h.h2.class("m-0 text-base font-semibold text-ink").children("Run a tool"),
                    h.p
                      .class("m-0 text-xs text-ink-3")
                      .children(
                        `Filtered to tools that accept ${selectedEntries.length} selected ${selectedEntries.length === 1 ? "file" : "files"}.`,
                      ),
                  ),
                  Button(h, {
                    onPress: Message.RunPaletteClosed(),
                  })
                    .class(smallButton)
                    .children("Close"),
                ),
                runTools.length === 0
                  ? h.p
                      .class("m-0 rounded-md border border-dashed border-hairline px-3 py-4 text-sm text-ink-3")
                      .children("No tool accepts every file in this selection.")
                  : h.ul.class("m-0 grid list-none gap-1 p-0 sm:grid-cols-2").children(
                      ...runTools.slice(0, 24).map((tool) =>
                        h.li.key(tool.slug).children(
                          Button(h, {
                            props: { disabled: model.creatingStack },
                            onPress: Message.RunTool({ slug: tool.slug }),
                          })
                            .class(`${smallButton} w-full justify-between`)
                            .attr("data-testid", `desk-run-tool-${tool.slug}`)
                            .children(
                              h.span.class("truncate").children(
                                suggestionLabel(tool, selectedEntries.length),
                              ),
                              h.span.class("text-ink-4").children("→"),
                            ),
                        ),
                      ),
                    ),
                runTools.length > 24
                  ? h.p
                      .class("m-0 text-xs text-ink-3")
                      .children(`Showing 24 of ${runTools.length} matching tools.`)
                  : null,
              )
          : null,
        h.section
          .class("max-w-[560px] py-4")
          .children(
            h.div
              .class("mb-1.5 flex justify-between gap-4 font-mono text-xs text-ink-3")
              .children(
                h.span.children(`${formatBytes(used)} of ${formatBytes(DESK_QUOTA_BYTES)}`),
                h.span.children(
                  `${model.entries.length} ${model.entries.length === 1 ? "file" : "files"}`,
                ),
              ),
            h.div
              .class("h-1.5 overflow-hidden rounded-full bg-surface-2")
              .children(
                h.div
                  .class("h-full rounded-full bg-accent")
                  .attr("style", `width:${percent}%`),
              ),
            h.div
              .class("mt-2 flex flex-wrap items-center gap-2")
              .children(
                Button(h, { onPress: Message.Evict() })
                  .class(smallButton)
                  .attr("data-testid", "desk-evict")
                  .children("Make room"),
                h.span
                  .class("font-mono text-xs text-ink-3")
                  .children("Evicts the oldest unpinned files only."),
              ),
            percent >= 80
              ? h.p
                  .class("m-0 mt-2 text-sm text-ink-3")
                  .children("The Desk is 80% full. Clear older files before a big drop.")
              : null,
          ),
        model.busy ? h.p.class("m-0 text-sm text-ink-3").children("Working on the local shelf…") : null,
        model.error === null
          ? null
          : h.p
              .class(
                "m-0 rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 px-4 py-3 text-sm text-ink-2",
              )
              .attr("role", "alert")
              .children(model.error),
        model.notice === null
          ? null
          : h.p
              .class(
                "m-0 rounded-[var(--radius-field)] border border-ok/30 bg-ok/5 px-3 py-2 text-sm text-ink-2",
              )
              .attr("role", "status")
              .attr("data-testid", "desk-status")
              .children(model.notice),
        model.entries.length === 0
          ? h.div
              .class(
                "empty-state rounded-[var(--radius-card)] border border-dashed border-hairline bg-card-2 px-6 py-10 text-center",
              )
              .children(
                h.p.class(eyebrowClass).children("Nothing on the desk yet"),
                h.p
                  .class("m-0 text-sm text-ink-3")
                  .children("Put a PDF, image, CSV, or archive here to start."),
              )
          : h.ul
              .class("desk-list my-4 grid list-none gap-3 p-0")
              .children(
                ...model.entries.map((entry) =>
                  h.li
                    .class(
                      Html.classNames(
                        "desk-card relative flex cursor-grab flex-col justify-between gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card active:cursor-grabbing sm:flex-row sm:p-5",
                        model.selected.includes(entry.id) ? "border-accent ring-1 ring-accent" : "",
                      ),
                    )
                    .key(entry.id)
                    .draggable({
                      "text/plain": entry.id,
                      "application/x-liteutils-desk-id": entry.id,
                    })
                    .children(
                      h.label
                        .class(
                          "absolute left-4 top-4 flex size-7 items-center justify-center rounded-md border border-hairline bg-canvas",
                        )
                        .attr("title", `Select ${entry.name}`)
                        .children(
                          h.input
                            .attr("type", "checkbox")
                            .attr("data-testid", `desk-select-${entry.id}`)
                            .attr("aria-label", `Select ${entry.name}`)
                            .checked(model.selected.includes(entry.id))
                            .on("change", ({ checked }) =>
                              Message.SelectionChanged({ id: entry.id, selected: checked }),
                            ),
                        ),
                      h.div.class("desk-card-main ml-9 grid min-w-0 gap-2").children(
                        h.div.children(
                          h.span
                            .class("desk-file-name block break-words font-semibold text-ink")
                            .children(entry.name),
                          h.span
                            .class("desk-file-meta block font-mono text-xs text-ink-3")
                            .children(
                              `${formatBytes(entry.size)} · ${entry.mime} · ${formatTime(entry.savedAt)}`,
                            ),
                        ),
                        model.renamingId === entry.id
                          ? h.div.class("rename-row flex flex-wrap gap-2").children(
                              h.input
                                .class(
                                  "h-10 min-w-0 flex-1 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25 sm:min-w-[14rem]",
                                )
                                .attr("aria-label", "New file name")
                                .value(model.renameValue)
                                .on("input", ({ value }) => Message.RenameChanged({ value })),
                              Button(h, { onPress: Message.RenameCommit({ id: entry.id }) })
                                .class(smallButton)
                                .children("Save name"),
                              Button(h, { onPress: Message.RenameCancel() })
                                .class(smallButton)
                                .children("Cancel"),
                            )
                          : h.div.class("desk-actions flex flex-wrap gap-2").children(
                              Button(h, { onPress: Message.Preview({ id: entry.id }) })
                                .class(smallButton)
                                .attr("data-testid", `desk-preview-button-${entry.id}`)
                                .children("Preview"),
                              Button(h, { onPress: Message.Download({ id: entry.id }) })
                                .class(smallButton)
                                .children("Download"),
                              Button(h, {
                                onPress: Message.RenameStart({
                                  id: entry.id,
                                  name: entry.name,
                                }),
                              })
                                .class(smallButton)
                                .children("Rename"),
                              Button(h, {
                                onPress: Message.Pin({ id: entry.id, pinned: !entry.pinned }),
                              })
                                .class(smallButton)
                                .children(entry.pinned ? "Unpin" : "Pin"),
                              Button(h, { onPress: Message.Delete({ id: entry.id }) })
                                .class(`${smallButton} text-bad hover:bg-bad/5`)
                                .children("Remove"),
                            ),
                      ),
                      entry.pinned
                        ? h.span
                            .class(
                              "pin-stamp absolute right-4 top-4 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3",
                            )
                            .children("PINNED")
                        : null,
                    ),
                ),
              ),
        model.preview === null
          ? null
          : h.section
              .class(
                "desk-preview mt-4 rounded-[var(--radius-card)] border border-hairline bg-card p-5 shadow-card",
              )
              .attr("data-testid", "desk-preview")
              .children(
                h.div
                  .class("preview-head mb-4 flex flex-wrap items-start justify-between gap-3")
                  .children(
                    h.div.class("min-w-0").children(
                      h.p.class(eyebrowClass).children("Preview"),
                      h.h2
                        .class("break-words text-xl font-semibold tracking-tight text-ink")
                        .children(previewName),
                    ),
                    Button(h, { onPress: Message.PreviewClose() })
                      .class(smallButton)
                      .children("Close preview"),
                  ),
                model.preview.error !== null
                  ? h.p
                      .class(
                        "m-0 rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 px-4 py-3 text-sm text-ink-2",
                      )
                      .attr("role", "alert")
                      .children(model.preview.error)
                  : model.preview.kind === "image" && model.preview.url !== null
                    ? h.img
                        .class(
                          "desk-preview-image mx-auto block max-h-[28rem] max-w-full rounded-[var(--radius-field)] border border-hairline bg-canvas-2",
                        )
                        .attr("src", model.preview.url)
                        .attr("alt", previewName)
                    : model.preview.kind === "pdf" && model.preview.url !== null
                      ? h.iframe
                          .class(
                            "desk-preview-pdf h-[32rem] w-full rounded-[var(--radius-field)] border border-hairline bg-canvas-2",
                          )
                          .attr("src", model.preview.url)
                          .attr("title", previewName)
                      : model.preview.kind === "text"
                        ? h.pre
                            .class(
                              "desk-preview-text max-h-96 overflow-auto rounded-[var(--radius-field)] border border-hairline bg-card-2 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words",
                            )
                            .children(model.preview.text ?? "")
                        : h.div
                            .class("desk-preview-other grid justify-items-start gap-3")
                            .children(
                              h.p
                                .class("m-0 text-sm text-ink-3")
                                .children("This file type previews as a download."),
                              model.preview.url === null
                                ? null
                                : h.a
                                    .class(smallButton)
                                    .attr("href", model.preview.url)
                                    .attr("download", previewName)
                                    .children("Download preview"),
                            ),
              ),
        model.entries.length === 0
          ? null
          : h.div
              .class("desk-footer mt-5 border-t border-dashed border-hairline pt-4")
              .children(
                model.clearArmed
                  ? h.div
                      .class("clear-confirm flex flex-wrap items-center gap-3")
                      .children(
                        h.p
                          .class("m-0 basis-full text-sm text-ink-3")
                          .children("Clear the whole shelf? This removes every local copy."),
                        Button(h, { onPress: Message.ClearCommit() })
                          .class(
                            "inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2",
                          )
                          .children("Yes, clear the Desk"),
                        Button(h, { onPress: Message.ClearCancel() })
                          .class(smallButton)
                          .children("Keep my files"),
                      )
                  : Button(h, { onPress: Message.ClearArmed() })
                      .class(smallButton)
                      .children("Clear the Desk"),
              ),
        h.section
          .class("desk-history mt-8 border-t border-hairline pt-5")
          .attr("data-testid", "desk-history")
          .children(
            h.div
              .class("history-head mb-4 flex flex-wrap items-start justify-between gap-3")
              .children(
                h.div.children(
                  h.p.class(eyebrowClass).children("Recently on the desk"),
                  h.h2
                    .class("text-2xl font-semibold tracking-tight text-ink")
                    .children("Your local trail"),
                ),
                Button(h, {
                  onPress: Message.ClearHistory(),
                  props: { disabled: !hasHistory },
                })
                  .class(smallButton)
                  .attr("data-testid", "clear-history")
                  .children("Clear history"),
              ),
            h.div.class("history-columns grid gap-5 md:grid-cols-2").children(
              h.div.class("history-column").children(
                h.h3
                  .class(
                    "mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3",
                  )
                  .children("Recent files"),
                model.history.files.length === 0
                  ? h.p
                      .class("m-0 text-sm text-ink-3")
                      .children("Files you save, preview, or download will appear here.")
                  : h.ul.class("history-list m-0 list-none p-0").children(
                      ...model.history.files.map((file) =>
                        h.li
                          .class(
                            "history-item flex items-baseline justify-between gap-3 border-b border-dotted border-hairline py-1.5 last:border-b-0",
                          )
                          .key(file.id)
                          .children(
                            deskIds.has(file.id)
                              ? Button(h, { onPress: Message.Preview({ id: file.id }) })
                                  .class(
                                    "history-file-link min-h-0 border-0 bg-transparent p-0 text-left text-sm text-ink-2 underline underline-offset-2 hover:text-ink",
                                  )
                                  .children(file.name)
                              : h.span
                                  .class("history-file-name break-words text-sm text-ink")
                                  .children(file.name),
                            h.span
                              .class(
                                "history-meta shrink-0 text-right font-mono text-[10px] text-ink-3",
                              )
                              .children(
                                deskIds.has(file.id)
                                  ? formatRelative(file.at)
                                  : `${formatRelative(file.at)} · no longer on the Desk`,
                              ),
                          ),
                      ),
                    ),
              ),
              h.div.class("history-column").children(
                h.h3
                  .class(
                    "mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3",
                  )
                  .children("Recent tools"),
                model.history.tools.length === 0
                  ? h.p.class("m-0 text-sm text-ink-3").children("Tools you visit will appear here.")
                  : h.ul.class("history-list m-0 list-none p-0").children(
                      ...model.history.tools.map((tool) =>
                        h.li
                          .class(
                            "history-item flex items-baseline justify-between gap-3 border-b border-dotted border-hairline py-1.5 last:border-b-0",
                          )
                          .key(tool.slug)
                          .children(
                            h.a
                              .class(
                                "history-tool-link text-sm text-ink underline decoration-hairline underline-offset-2 hover:decoration-ink-3",
                              )
                              .attr("href", `/tools/${tool.slug}`)
                              .children(tool.name),
                            h.span
                              .class(
                                "history-meta shrink-0 text-right font-mono text-[10px] text-ink-3",
                              )
                              .children(formatRelative(tool.at)),
                          ),
                      ),
                    ),
              ),
            ),
          ),
      )

    return FileDrop(h, {
      props: {
        multiple: true,
        maxSize: ByteSize.mebibytes(512),
      },
      onEmit: {
        Picked: ({ files }) => Message.FilesPicked({ files: [...files] }),
        Rejected: ({ reason }) => Message.FilesRejected({ reason }),
      },
      view: (drop) => drop.root(page),
    })
  },
})

export const DeskPage = Component.provide(DeskPageView, () =>
  Layer.mergeAll(DeskStageMany.layer, CreateStack.layer),
)
