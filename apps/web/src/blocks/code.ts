import { UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { Switch } from "effect/ui/kit"
import { CopyButton } from "./CopyButton.ts"
import {
  actionRowClass,
  DownloadLink,
  headerClass,
  languageLabel,
  languageMime,
  monoClass,
  surfaceClass,
  textDataUrl,
} from "./shared.ts"

const Message = UiSchema.TaggedEnum({
  ToggledWrap: { wrap: Schema.Boolean },
})
type Message = typeof Message.Type

const CodeLanguageSchema = Schema.Literals([
  "text",
  "json",
  "css",
  "html",
  "xml",
  "svg",
  "sql",
  "yaml",
  "js",
  "ts",
  "markdown",
  "csv",
])

/** A line-numbered code surface with Copy, Download and a wrap switch. */
export const CodeBlockView = Html.component({
  name: "ResultCodeBlock",
  props: Schema.Struct({
    language: CodeLanguageSchema,
    code: Schema.String,
    fileName: Schema.optional(Schema.String),
    id: Schema.String,
  }),
  model: Schema.Struct({ wrap: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ wrap: false }),
  update: {
    ToggledWrap: ($, { wrap }) => $.evolve({ wrap }),
  },
  view: (h, model) => {
    const language = h.props.language
    const lines = h.props.code.split(/\r?\n/)
    const wrapClass = model.wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
    return h.div
      .class(surfaceClass)
      .attr("data-block-kind", "code")
      .children(
        h.div.class(headerClass).children(
          h.p
            .class("m-0 flex items-center gap-2 font-medium text-ink-2")
            .children(
              languageLabel(language),
              h.span
                .class("font-mono text-[10px] font-normal text-ink-3")
                .children(`${lines.length} ${lines.length === 1 ? "line" : "lines"}`),
            ),
          h.div.class(actionRowClass).children(
            CopyButton(h, {
              key: "copy",
              props: { text: h.props.code, label: "Copy", ariaLabel: "Copy code" },
            }),
            Switch(h, {
              props: { checked: model.wrap },
              onToggle: ({ checked }) => Message.ToggledWrap({ wrap: checked }),
              view: (parts) =>
                h.label
                  .class("inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-3")
                  .children(
                    parts
                      .root(
                        h.button
                          .class(
                            "relative h-4 w-7 rounded-full border border-hairline bg-surface-2 transition-colors data-[checked]:border-accent data-[checked]:bg-accent",
                          )
                          .attr("aria-label", "Wrap lines"),
                      )
                      .children(
                        parts.thumb(
                          h.span.class(
                            "block size-2.5 translate-x-0.5 rounded-full bg-card transition-transform data-[checked]:translate-x-3.5",
                          ),
                        ),
                      ),
                    "Wrap",
                  ),
            }),
            h.props.fileName === undefined
              ? null
              : DownloadLink(h, {
                  href: textDataUrl(languageMime(language), h.props.code),
                  name: h.props.fileName,
                  label: "Download",
                }),
          ),
        ),
        h.div.class("max-h-96 overflow-auto p-0").children(
          h.ol.class("m-0 grid w-max min-w-full list-none gap-0 p-0 py-2").children(
            ...lines.map((line, index) =>
              h.li
                .key(String(index))
                .class("grid grid-cols-[3rem_minmax(0,1fr)] items-start px-2")
                .children(
                  h.span
                    .class(
                      "select-none pr-3 text-right font-mono text-[11px] leading-relaxed text-ink-4",
                    )
                    .attr("aria-hidden", "true")
                    .children(String(index + 1)),
                  h.code
                    .class(`block min-w-0 rounded px-1 text-ink ${monoClass} ${wrapClass}`)
                    .children(line.length === 0 ? "\u00a0" : line),
                ),
            ),
          ),
        ),
      )
  },
})
