import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "# Field Notes",
  "",
  "A **small** demo with *emphasis*, `inline code`, and a [safe link](https://example.com).",
  "",
  "- Count words",
  "- Sort lines",
  "",
  "> Quiet work, kept on the desk.",
  "",
  "| Tool | Drawer |",
  "| --- | --- |",
  "| Word Tally | Words |",
  "",
  "```js",
  "const local = true",
  "```",
  "",
  "---",
].join("\n")

/**
 * Replaces the legacy `markdown-preview` page. The result is HTML, so a
 * recipe passes the same sanitised fragment the preview shows.
 */
export const meta = defineMeta({
  id: "markdown-preview",
  kind: "compute",
  layout: "split-text",
  icon: "eye",
  output: "html",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Markdown", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".md", ".markdown", ".txt"],
      placeholder: "Type or paste Markdown, or drop a .md file",
    }),
  },
  presets: [
    {
      slug: "markdown-preview",
      name: "Markdown Preview",
      description:
        "Render Markdown as a sanitized page preview with headings, lists, tables, quotes and fenced code.",
      category: "text",
      keywords: [
        "markdown preview",
        "markdown viewer",
        "render markdown",
        "md preview",
        "sanitized html",
      ],
      legacySlugs: [],
      copy: {
        example: "# Field Notes plus a table → a rendered heading, list and table",
        howTo: [
          "Paste Markdown or drop a .md file",
          "Read the sandboxed HTML preview as you type",
          "Copy the rendered HTML when you need the fragment",
        ],
        faq: [
          {
            q: "Is the HTML sanitized?",
            a: "Yes. The renderer escapes raw HTML first, recognises a small Markdown subset, and only links http, https and same-page anchors.",
          },
          {
            q: "Which Markdown features are supported?",
            a: "Headings, paragraphs, emphasis, inline code, fenced code, lists, quotes, horizontal rules, GitHub-style tables and safe links. Raw HTML and images are shown as text.",
          },
        ],
      },
    },
  ],
  legacyOptions: (_options, _legacySlug) => ({}),
})
