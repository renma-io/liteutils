import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { DeskSave } from "../commands/Desk.ts"
import { Icon } from "../Icon.ts"
import { Button } from "../ui/index.ts"
import {
  bodyClass,
  formatBytes,
  headerClass,
  mimeGroup,
  mutedTextClass,
  surfaceClass,
} from "./shared.ts"

const Message = UiSchema.TaggedEnum({
  Save: {},
  Saved: {},
  SaveFailed: { message: Schema.String },
})
type Message = typeof Message.Type

/** A result file: MIME-aware preview, Download and Save to Desk. */
export const FileBlockView = Html.component({
  name: "ResultFileBlock",
  props: Schema.Struct({
    name: Schema.String,
    mime: Schema.String,
    caption: Schema.optional(Schema.String),
    data: Schema.Unknown,
    url: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({
    saving: Schema.Boolean,
    saved: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
  }),
  message: Message,
}).make({
  init: () => ({ saving: false, saved: false, error: null }),
  update: ($, message) => {
    switch (message._tag) {
      case "Save": {
        const data = $.props.data
        if (!(data instanceof Blob)) {
          return $.evolve({ error: "This file has no bytes to save." })
        }
        const file = new File([data], $.props.name, {
          type: $.props.mime === "" ? "application/octet-stream" : $.props.mime,
        })
        return $.evolve({ saving: true, error: null }).run(
          DeskSave.make({ files: [file] }).pipe(
            Command.map((result) =>
              result.error === null && result.entries.length > 0
                ? Message.Saved()
                : Message.SaveFailed({
                    message: result.error ?? "The file could not be saved to the Desk.",
                  }),
            ),
          ),
        )
      }
      case "Saved":
        return $.evolve({ saving: false, saved: true, error: null })
      case "SaveFailed":
        return $.evolve({ saving: false, error: message.message })
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const group = mimeGroup(h.props.mime)
    const size = h.props.data instanceof Blob ? h.props.data.size : undefined
    const preview =
      group === "image" && h.props.url !== undefined
        ? h.div
            .class("checkerboard p-3")
            .children(
              h.img
                .class(
                  "mx-auto block max-h-[28rem] max-w-full rounded-[var(--radius-field)] border border-hairline bg-white",
                )
                .attr("src", h.props.url)
                .attr("alt", h.props.name),
            )
        : group === "audio" && h.props.url !== undefined
          ? h.div
              .class("p-3")
              .children(
                h.audio
                  .class("w-full")
                  .attr("controls", "")
                  .attr("src", h.props.url)
                  .attr("aria-label", h.props.name),
              )
          : group === "video" && h.props.url !== undefined
            ? h.div
                .class("bg-black p-2")
                .children(
                  h.video
                    .class("mx-auto block max-h-[28rem] w-full")
                    .attr("controls", "")
                    .attr("src", h.props.url)
                    .attr("aria-label", h.props.name),
                )
            : group === "pdf" && h.props.url !== undefined
              ? h.iframe
                  .class("h-[28rem] w-full border-0 bg-card")
                  .attr("src", h.props.url)
                  .attr("title", h.props.name)
              : h.div
                  .class(`flex items-center gap-3 ${bodyClass}`)
                  .children(
                    h.span.class("text-ink-3").children(Icon(h, "file", "size-5")),
                    h.p
                      .class("m-0 text-sm text-ink-3")
                      .children("This file type has no inline preview. Download it below."),
                  )

    return h.div
      .class(surfaceClass)
      .attr("data-block-kind", "file")
      .children(
        h.div.class(headerClass).children(
          h.div
            .class("flex min-w-0 items-center gap-2")
            .children(
              h.span.class("text-ink-3").children(Icon(h, "file", "size-4")),
              h.p.class("m-0 min-w-0 truncate font-medium text-ink-2").children(h.props.name),
              h.span
                .class("shrink-0 font-mono text-[10px] text-ink-3")
                .children(group === "other" ? h.props.mime : group.toUpperCase()),
            ),
          h.div.class("flex flex-wrap items-center gap-2").children(
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              props: { disabled: model.saving || model.saved },
              onPress: Message.Save(),
            })
              .class("h-7 px-2 text-[11px]")
              .children(model.saving ? "Saving…" : model.saved ? "Saved to Desk" : "Save to Desk"),
            h.props.url === undefined
              ? null
              : h.a
                  .class(
                    "inline-flex h-7 items-center rounded-md border border-hairline bg-card px-2 text-[11px] font-medium text-ink-2 no-underline hover:bg-surface",
                  )
                  .attr("href", h.props.url)
                  .attr("download", h.props.name)
                  .children("Download"),
          ),
        ),
        preview,
        h.div
          .class("flex flex-wrap items-center justify-between gap-2 px-3 pb-3")
          .children(
            h.p
              .class(mutedTextClass)
              .children(
                [h.props.caption, size === undefined ? undefined : formatBytes(size)]
                  .filter((part) => part !== undefined && part.length > 0)
                  .join(" · "),
              ),
            model.error === null
              ? null
              : h.p.class("m-0 text-xs text-bad").attr("role", "alert").children(model.error),
          ),
      )
  },
})
