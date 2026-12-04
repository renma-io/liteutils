import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import { DeskEntry } from "../deskStore.ts"
import {
  DeskClear,
  DeskDelete,
  DeskDownload,
  DeskList,
  DeskPin,
  DeskRename,
  DeskSave,
} from "../commands/Desk.ts"

const DESK_QUOTA_BYTES = 512 * 1024 * 1024

const Model = Schema.Struct({
  entries: Schema.Array(DeskEntry),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  renamingId: Schema.NullOr(Schema.String),
  renameValue: Schema.String,
  clearArmed: Schema.Boolean,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Loaded: { entries: Schema.Array(DeskEntry) },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  Saved: { entries: Schema.Array(DeskEntry) },
  SavedFailed: {},
  ReloadRequested: {},
  Delete: { id: Schema.String },
  Download: { id: Schema.String },
  RenameStart: { id: Schema.String, name: Schema.String },
  RenameChanged: { value: Schema.String },
  RenameCommit: { id: Schema.String },
  RenameCancel: {},
  Pin: { id: Schema.String, pinned: Schema.Boolean },
  ClearArmed: {},
  ClearCommit: {},
  ClearCancel: {},
})
type Message = typeof Message.Type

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

const reload = (): ReturnType<typeof Message.ReloadRequested> => Message.ReloadRequested()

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
      renamingId: null,
      renameValue: "",
      clearArmed: false,
    }).run(DeskList.make({}).pipe(Command.map((entries) => Message.Loaded({ entries })))),
  update: ($, message) => {
    switch (message._tag) {
      case "Loaded":
        return { ...$.model, entries: [...message.entries], busy: false, error: null }
      case "FilesPicked":
        return $.set({ ...$.model, busy: true, error: null }).run(
          DeskSave.make({ files: [...message.files] }).pipe(
            Command.map((entries) => Message.Saved({ entries })),
          ),
        )
      case "Saved":
        return {
          ...$.model,
          entries: [...message.entries, ...$.model.entries],
          busy: false,
        }
      case "SavedFailed":
        return { ...$.model, busy: false, error: "The files could not be saved to the Desk." }
      case "ReloadRequested":
        return $.set({ ...$.model, busy: true }).run(
          DeskList.make({}).pipe(Command.map((entries) => Message.Loaded({ entries }))),
        )
      case "Delete":
        return $.run(DeskDelete.make({ id: message.id }).pipe(Command.map(() => reload())))
      case "Download":
        return $.run(DeskDownload.make({ id: message.id }).pipe(Command.map(() => reload())))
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
      case "ClearArmed":
        return { ...$.model, clearArmed: true }
      case "ClearCancel":
        return { ...$.model, clearArmed: false }
      case "ClearCommit":
        return $.set({ ...$.model, clearArmed: false }).run(
          DeskClear.make({}).pipe(Command.map(() => reload())),
        )
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const used = model.entries.reduce((total, entry) => total + entry.size, 0)
    const percent = Math.min(100, (used / DESK_QUOTA_BYTES) * 100)
    return h.div.class("page desk-page").children(
      h.header.class("page-hero").children(
        h.p.class("eyebrow").children("The Desk"),
        h.h1.children("Files that stay put."),
        h.p.class("tool-lede").children(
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
        h.p.class("muted").children(
          "Read locally · stored in IndexedDB + OPFS · never uploaded",
        ),
      ),
      h.section.class("desk-usage").children(
        h.div.class("usage-head").children(
          h.span.children(`${formatBytes(used)} of ${formatBytes(DESK_QUOTA_BYTES)}`),
          h.span.children(`${model.entries.length} ${model.entries.length === 1 ? "file" : "files"}`),
        ),
        h.div
          .class("progress-track")
          .children(h.div.class("progress-fill").attr("style", `width:${percent}%`)),
        percent >= 80
          ? h.p.class("muted").children("The Desk is 80% full. Clear older files before a big drop.")
          : null,
      ),
      model.busy ? h.p.class("muted").children("Working on the local shelf…") : null,
      model.error === null ? null : h.p.class("tool-error").children(model.error),
      model.entries.length === 0
        ? h.div.class("empty-state").children(
            h.p.class("eyebrow").children("Nothing on the desk yet"),
            h.p.children("Put a PDF, image, CSV, or archive here to start."),
          )
        : h.ul.class("desk-list").children(
            ...model.entries.map((entry) =>
              h.li.class("desk-card").key(entry.id).children(
                h.div.class("desk-card-main").children(
                  h.div.children(
                    h.span.class("desk-file-name").children(entry.name),
                    h.span.class("desk-file-meta").children(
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
      model.entries.length === 0
        ? null
        : h.div.class("desk-footer").children(
            model.clearArmed
              ? h.div.class("clear-confirm").children(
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
    )
  },
})
