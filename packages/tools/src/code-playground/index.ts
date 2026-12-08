import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { buildPreview, type PlaygroundFocus } from "./render.ts"

const bytes = (value: string): number => new TextEncoder().encode(value).byteLength

export default defineCompute(meta, {
  compute: (values) => {
    if (
      values.html.trim().length === 0 &&
      values.css.trim().length === 0 &&
      values.js.trim().length === 0
    ) {
      return {
        blocks: [
          B.notice(
            "info",
            "Nothing to preview",
            "Add HTML, CSS or JavaScript to the panes above and the preview will render here.",
          ),
        ],
      }
    }
    const focus: PlaygroundFocus =
      values.focus === "css" || values.focus === "js" ? values.focus : "html"
    const preview = buildPreview({
      focus,
      html: values.html,
      css: values.css,
      js: values.js,
    })
    return {
      primaryText: preview.document,
      blocks: [
        preview.allowScripts
          ? B.html(preview.document, { allowScripts: true })
          : B.html(preview.document),
        B.stats([
          ["Document", `${bytes(preview.document)} B`],
          ["Scripts", preview.allowScripts ? "on" : "off"],
          ["Network", "blocked by policy"],
        ]),
      ],
    }
  },
})
