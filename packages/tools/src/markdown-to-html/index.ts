import { B, defineCompute } from "@liteutils/toolkit"
import { escapeHtml, renderMarkdown } from "../_shared/markdown.ts"
import { meta } from "./meta.ts"

/** Copied from the frozen legacy document wrapper, including its page styles. */
const documentFor = (title: string, body: string): string =>
  [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escapeHtml(title)}</title>`,
    "<style>",
    "  :root { color-scheme: light dark; }",
    "  body { max-width: 44rem; margin: 3rem auto; padding: 0 1.25rem; background: #f4f0e8; color: #211d17; font: 16px/1.65 system-ui, sans-serif; }",
    "  h1, h2, h3, h4, h5, h6 { line-height: 1.2; margin: 1.6em 0 0.5em; }",
    "  a { color: #2a7f78; }",
    "  code { background: #ede6d8; border-radius: 3px; padding: 0.1em 0.3em; font-family: ui-monospace, monospace; }",
    "  pre { overflow-x: auto; background: #ede6d8; border-radius: 6px; padding: 1rem; }",
    "  pre code { background: transparent; padding: 0; }",
    "  blockquote { border-left: 3px solid #c9bfae; margin-left: 0; padding-left: 1rem; color: #5c554a; }",
    "  table { border-collapse: collapse; width: 100%; }",
    "  th, td { border: 1px solid #c9bfae; padding: 0.4rem 0.6rem; text-align: left; }",
    "  hr { border: 0; border-top: 1px solid #c9bfae; }",
    "</style>",
    "</head>",
    "<body>",
    "<main>",
    body,
    "</main>",
    "</body>",
    "</html>",
  ].join("\n")

export default defineCompute(meta, {
  compute: (values) => {
    const title = values.title.trim() || "Markdown document"
    const body = renderMarkdown(values.text)
    const html = documentFor(title, body)
    return {
      primaryText: html,
      blocks: [
        B.code("html", html, { fileName: "document.html" }),
        B.stats([
          ["Title", title],
          [
            "Body elements",
            String((body.match(/<h[1-6]|<p>|<ul>|<ol>|<table>|<pre>/gu) ?? []).length),
          ],
          ["HTML characters", String(html.length)],
        ]),
      ],
    }
  },
})
