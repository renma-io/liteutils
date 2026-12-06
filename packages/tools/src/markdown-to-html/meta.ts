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

/** Replaces the legacy `markdown-to-html` page with the same standalone document. */
export const meta = defineMeta({
  id: "markdown-to-html",
  kind: "compute",
  layout: "split-text",
  icon: "code",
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
    title: F.text("Document title", "Field Notes", {
      hint: "Used for the browser tab and the standalone HTML file.",
    }),
  },
  presets: [
    {
      slug: "markdown-to-html",
      name: "Markdown to HTML",
      description:
        "Convert Markdown into a complete, sanitized HTML document with readable page styles and a chosen title.",
      category: "text",
      keywords: [
        "markdown to html",
        "markdown converter",
        "md to html",
        "html document",
        "markdown export",
      ],
      legacySlugs: [],
      copy: {
        example: "# Field Notes → a complete HTML document titled Field Notes",
        howTo: [
          "Paste Markdown or drop a .md file",
          "Give the document a title for the browser tab",
          "Copy the full HTML document into a file or a page",
        ],
        faq: [
          {
            q: "Does it keep tables?",
            a: "Yes. GitHub-style tables, headings, lists, quotes, fenced code and safe links are converted. Raw HTML is escaped rather than passed through.",
          },
          {
            q: "Is the whole page included?",
            a: "Yes. The result starts with a doctype and contains a head, a title, a small style sheet and a main element, so it can be saved as a standalone .html file.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    title: options["title"] ?? "Field Notes",
  }),
})
