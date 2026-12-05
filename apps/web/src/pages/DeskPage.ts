import { Command, UiSchema } from "effect/ui"
import { ByteSize, Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button, FileDrop } from "effect/ui/kit"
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
} from "../commands/Desk.ts"
import { HistoryClear, HistoryList, HistoryRecordFile } from "../commands/History.ts"
import { HistoryState } from "../historyStore.ts"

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
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  DeskLoaded: { entries: Schema.Array(DeskEntry) },
  HistoryLoaded: { history: HistoryState },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesRejected: { reason: Schema.String },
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

export const DeskPage = Html.component({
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
    }).run(
      DeskList.make({}).pipe(Command.map((entries) => deskLoaded(entries))),
      HistoryList.make({}).pipe(Command.map((history) => historyLoaded(history))),
    ),
  update: ($, message) => {
    switch (message._tag) {
      case "DeskLoaded":
        return { ...$.model, entries: [...message.entries], busy: false }
      case "HistoryLoaded":
        return { ...$.model, history: message.history }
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
        return $.set({ ...$.model, clearArmed: false, preview: null }).run(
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

    const page = h.div.class("page desk-page").children(
      h.header
        .class("page-hero")
        .children(
          h.p.class("eyebrow").children("The Desk"),
          h.h1.children("Files that stay put."),
          h.p
            .class("tool-lede")
            .children(
              "Drop a file here and it survives a tool switch, a reload, and a flight. The shelf lives in your browser's local storage, not on a server.",
            ),
        ),
      h.section.class("desk-toolbar").children(
        h.label.class("file-button primary-button").children(
          h.span.children("Put files on the Desk"),
          h.input
            .attr("type", "file")
            .attr("multiple", "")
            .attr("data-testid", "desk-file-input")
            .class("sr-only")
            .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
        ),
        h.p.class("muted").children("Read locally · stored in IndexedDB + OPFS · never uploaded"),
      ),
      h.p
        .class("desk-drop-hint muted")
        .children("Drop files anywhere on this page to put them on the Desk."),
      h.section
        .class("desk-usage")
        .children(
          h.div
            .class("usage-head")
            .children(
              h.span.children(`${formatBytes(used)} of ${formatBytes(DESK_QUOTA_BYTES)}`),
              h.span.children(
                `${model.entries.length} ${model.entries.length === 1 ? "file" : "files"}`,
              ),
            ),
          h.div
            .class("progress-track")
            .children(h.div.class("progress-fill").attr("style", `width:${percent}%`)),
          h.div
            .class("usage-actions")
            .children(
              Button(h, { onPress: Message.Evict() })
                .class("secondary-button small-button")
                .attr("data-testid", "desk-evict")
                .children("Make room"),
              h.span.class("muted").children("Evicts the oldest unpinned files only."),
            ),
          percent >= 80
            ? h.p
                .class("muted")
                .children("The Desk is 80% full. Clear older files before a big drop.")
            : null,
        ),
      model.busy ? h.p.class("muted").children("Working on the local shelf…") : null,
      model.error === null ? null : h.p.class("tool-error").children(model.error),
      model.notice === null
        ? null
        : h.p
            .class("desk-status-note")
            .attr("role", "status")
            .attr("data-testid", "desk-status")
            .children(model.notice),
      model.entries.length === 0
        ? h.div
            .class("empty-state")
            .children(
              h.p.class("eyebrow").children("Nothing on the desk yet"),
              h.p.children("Put a PDF, image, CSV, or archive here to start."),
            )
        : h.ul.class("desk-list").children(
            ...model.entries.map((entry) =>
              h.li
                .class("desk-card")
                .key(entry.id)
                .draggable({
                  "text/plain": entry.id,
                  "application/x-liteutils-desk-id": entry.id,
                })
                .children(
                  h.div.class("desk-card-main").children(
                    h.div.children(
                      h.span.class("desk-file-name").children(entry.name),
                      h.span
                        .class("desk-file-meta")
                        .children(
                          `${formatBytes(entry.size)} · ${entry.mime} · ${formatTime(entry.savedAt)}`,
                        ),
                    ),
                    model.renamingId === entry.id
                      ? h.div.class("rename-row").children(
                          h.input
                            .class("field-input")
                            .attr("aria-label", "New file name")
                            .value(model.renameValue)
                            .on("input", ({ value }) => Message.RenameChanged({ value })),
                          Button(h, { onPress: Message.RenameCommit({ id: entry.id }) })
                            .class("secondary-button")
                            .children("Save name"),
                          Button(h, { onPress: Message.RenameCancel() })
                            .class("secondary-button")
                            .children("Cancel"),
                        )
                      : h.div.class("desk-actions").children(
                          Button(h, { onPress: Message.Preview({ id: entry.id }) })
                            .class("secondary-button")
                            .attr("data-testid", `desk-preview-button-${entry.id}`)
                            .children("Preview"),
                          Button(h, { onPress: Message.Download({ id: entry.id }) })
                            .class("secondary-button")
                            .children("Download"),
                          Button(h, {
                            onPress: Message.RenameStart({ id: entry.id, name: entry.name }),
                          })
                            .class("secondary-button")
                            .children("Rename"),
                          Button(h, {
                            onPress: Message.Pin({ id: entry.id, pinned: !entry.pinned }),
                          })
                            .class("secondary-button")
                            .children(entry.pinned ? "Unpin" : "Pin"),
                          Button(h, { onPress: Message.Delete({ id: entry.id }) })
                            .class("secondary-button danger-button")
                            .children("Remove"),
                        ),
                  ),
                  entry.pinned ? h.span.class("pin-stamp").children("PINNED") : null,
                ),
            ),
          ),
      model.preview === null
        ? null
        : h.section
            .class("desk-preview")
            .attr("data-testid", "desk-preview")
            .children(
              h.div
                .class("preview-head")
                .children(
                  h.div.children(
                    h.p.class("eyebrow").children("Preview"),
                    h.h2.children(previewName),
                  ),
                  Button(h, { onPress: Message.PreviewClose() })
                    .class("secondary-button")
                    .children("Close preview"),
                ),
              model.preview.error !== null
                ? h.p.class("tool-error").children(model.preview.error)
                : model.preview.kind === "image" && model.preview.url !== null
                  ? h.img
                      .class("desk-preview-image")
                      .attr("src", model.preview.url)
                      .attr("alt", previewName)
                  : model.preview.kind === "pdf" && model.preview.url !== null
                    ? h.iframe
                        .class("desk-preview-pdf")
                        .attr("src", model.preview.url)
                        .attr("title", previewName)
                    : model.preview.kind === "text"
                      ? h.pre.class("desk-preview-text").children(model.preview.text ?? "")
                      : h.div
                          .class("desk-preview-other")
                          .children(
                            h.p.children("This file type previews as a download."),
                            model.preview.url === null
                              ? null
                              : h.a
                                  .class("secondary-button")
                                  .attr("href", model.preview.url)
                                  .attr("download", previewName)
                                  .children("Download preview"),
                          ),
            ),
      model.entries.length === 0
        ? null
        : h.div
            .class("desk-footer")
            .children(
              model.clearArmed
                ? h.div
                    .class("clear-confirm")
                    .children(
                      h.p.children("Clear the whole shelf? This removes every local copy."),
                      Button(h, { onPress: Message.ClearCommit() })
                        .class("primary-button")
                        .children("Yes, clear the Desk"),
                      Button(h, { onPress: Message.ClearCancel() })
                        .class("secondary-button")
                        .children("Keep my files"),
                    )
                : Button(h, { onPress: Message.ClearArmed() })
                    .class("secondary-button")
                    .children("Clear the Desk"),
            ),
      h.section
        .class("desk-history")
        .attr("data-testid", "desk-history")
        .children(
          h.div.class("history-head").children(
            h.div.children(
              h.p.class("eyebrow").children("Recently on the desk"),
              h.h2.children("Your local trail"),
            ),
            Button(h, {
              onPress: Message.ClearHistory(),
              props: { disabled: !hasHistory },
            })
              .class("secondary-button small-button")
              .attr("data-testid", "clear-history")
              .children("Clear history"),
          ),
          h.div.class("history-columns").children(
            h.div.class("history-column").children(
              h.h3.children("Recent files"),
              model.history.files.length === 0
                ? h.p
                    .class("muted")
                    .children("Files you save, preview, or download will appear here.")
                : h.ul.class("history-list").children(
                    ...model.history.files.map((file) =>
                      h.li
                        .class("history-item")
                        .key(file.id)
                        .children(
                          deskIds.has(file.id)
                            ? Button(h, { onPress: Message.Preview({ id: file.id }) })
                                .class("link-button history-file-link")
                                .children(file.name)
                            : h.span.class("history-file-name").children(file.name),
                          h.span
                            .class("history-meta")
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
              h.h3.children("Recent tools"),
              model.history.tools.length === 0
                ? h.p.class("muted").children("Tools you visit will appear here.")
                : h.ul.class("history-list").children(
                    ...model.history.tools.map((tool) =>
                      h.li
                        .class("history-item")
                        .key(tool.slug)
                        .children(
                          h.a
                            .class("history-tool-link")
                            .attr("href", `/tools/${tool.slug}`)
                            .children(tool.name),
                          h.span.class("history-meta").children(formatRelative(tool.at)),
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
