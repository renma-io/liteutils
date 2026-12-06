import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { Button } from "../ui/index.ts"
import { DownloadLink, headerClass, surfaceClass } from "./shared.ts"

const Message = UiSchema.TaggedEnum({
  DownloadPng: {},
  PngDone: { ok: Schema.Boolean },
})
type Message = typeof Message.Type

const svgUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** Inline SVG preview on a checkerboard, with SVG and PNG downloads. */
export const SvgBlockView = Html.component({
  name: "ResultSvgBlock",
  props: Schema.Struct({
    svg: Schema.String,
    alt: Schema.String,
    fileName: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ working: Schema.Boolean, failed: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ working: false, failed: false }),
  update: ($, message) => {
    switch (message._tag) {
      case "DownloadPng":
        return $.set({ working: true, failed: false }).run(
          DownloadSvgPng.make({
            svg: $.props.svg,
            fileName: $.props.fileName ?? "image.svg",
          }).pipe(Command.map((ok) => Message.PngDone({ ok }))),
        )
      case "PngDone":
        return $.set({ working: false, failed: !message.ok })
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const name = h.props.fileName ?? "image.svg"
    return h.div
      .class(surfaceClass)
      .attr("data-block-kind", "svg")
      .children(
        h.div.class(headerClass).children(
          h.p.class("m-0 font-medium text-ink-2").children("SVG"),
          h.div.class("flex flex-wrap items-center gap-2").children(
            DownloadLink(h, {
              href: svgUrl(h.props.svg),
              name,
              label: "Download SVG",
            }),
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              props: { disabled: model.working },
              onPress: Message.DownloadPng(),
            })
              .class("h-7 px-2 text-[11px]")
              .children(model.working ? "Preparing…" : "Download PNG"),
          ),
        ),
        h.div
          .class("checkerboard flex items-center justify-center p-4")
          .children(
            h.img
              .class("mx-auto block max-h-[28rem] max-w-full")
              .attr("src", svgUrl(h.props.svg))
              .attr("alt", h.props.alt),
          ),
        model.failed
          ? h.p
              .class("m-0 px-3 pb-2 text-xs text-bad")
              .attr("role", "status")
              .children(
                "The PNG could not be prepared in this browser. The SVG download still works.",
              )
          : null,
      )
  },
})
