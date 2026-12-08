import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "# Field Notes",
  "",
  "A **small** document with [a safe link](https://example.com) and `inline code`.",
  "",
  "- First item",
  "- Second item",
  "",
  "> Quiet work, kept on the desk.",
].join("\n")

/**
 * The editor keeps the Markdown source as its answer and renders a sanitized
 * preview beside it. That is a pure function of the text and the line-ending
 * settings, so the page is compute: the preview is the result, not a separate
 * document that only exists in a workspace.
 */
export const meta = defineMeta({
  id: "markdown-editor",
  kind: "compute",
  layout: "split-text",
  icon: "text",
  output: "markdown",
  accepts: ["markdown", "text"],
  fields: {
    text: F.text("Markdown", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".md", ".markdown", ".txt"],
      placeholder: "Write Markdown, or drop a .md or .txt file",
    }),
    lineEnding: F.choice(
      "Line endings",
      "lf",
      [
        ["lf", "LF (Unix)"],
        ["crlf", "CRLF (Windows)"],
      ],
      { control: "segmented", hint: "Applied to the copied Markdown, not the preview." },
    ),
    finalNewline: F.toggle("End with one newline", true, {
      hint: "Most Markdown tools expect a single final newline; turn it off for an exact paste.",
    }),
  },
  presets: [
    {
      slug: "markdown-editor",
      name: "Markdown Editor",
      description:
        "Write Markdown with a live sanitized preview, then copy the source with consistent line endings.",
      category: "text",
      alsoIn: [],
      keywords: [
        "markdown editor",
        "write markdown",
        "markdown preview editor",
        "md editor",
        "markdown pad",
      ],
      defaults: { lineEnding: "lf", finalNewline: true },
      copy: {
        example: "# Field Notes plus a list → the same Markdown with a rendered preview beside it",
        howTo: [
          "Write Markdown in the left pane, or drop a .md or .txt file",
          "Read the sanitized preview as it updates",
          "Copy the Markdown source; the line-ending settings apply to it",
        ],
        faq: [
          {
            q: "How is this different from Markdown Preview?",
            a: "Markdown Preview's answer is the rendered HTML, so a recipe passes HTML on. This editor keeps the Markdown source as the answer and shows the preview as a second block, so the next step can be a Markdown-aware tool.",
          },
          {
            q: "Does it add bold or heading buttons?",
            a: "No. It is a plain Markdown editor with a live preview. Type the Markdown syntax directly; the preview shows what the small renderer understands.",
          },
          {
            q: "Is the preview safe to paste into a page?",
            a: "Yes. Raw HTML is escaped first, links are limited to http, https and same-page anchors, and the output contains no scripts. The preview is a reading aid, not a full CommonMark implementation.",
          },
        ],
      },
    },
  ],
})
