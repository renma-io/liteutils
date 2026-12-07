import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "# Field Notes",
  "",
  "A **small** document with [a safe link](https://example.com) and `inline code`.",
  "",
  "## Contents",
  "",
  "- First item",
  "- Second item",
  "",
  "> Quiet work, kept on the desk.",
  "",
  "```js",
  "const local = true",
  "```",
].join("\n")

export const meta = defineMeta({
  id: "markdown-tools",
  kind: "compute",
  layout: "split-text",
  icon: "text",
  output: "markdown",
  accepts: ["markdown", "text"],
  fields: {
    text: F.text("Markdown or HTML", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".md", ".markdown", ".html", ".htm", ".txt"],
      placeholder: "Paste Markdown or an HTML fragment, or drop a text file",
    }),
    mode: F.choice(
      "Operation",
      "format",
      [
        ["html", "HTML to Markdown"],
        ["format", "Format Markdown"],
        ["links", "Extract links"],
        ["toc", "Build a table of contents"],
      ],
      { control: "select" },
    ),
    maxDepth: F.number("Deepest heading", 3, {
      min: 1,
      max: 6,
      step: 1,
      visibleWhen: { field: "mode", is: ["toc"] },
      hint: "Headings deeper than this are left out of the contents list.",
    }),
    keepImages: F.toggle("Keep images", true, {
      visibleWhen: { field: "mode", is: ["html"] },
      hint: "When off, image alt text is kept and the image markup is dropped.",
    }),
  },
  presets: [
    {
      slug: "html-to-markdown",
      name: "HTML to Markdown",
      description:
        "Convert a small HTML fragment into Markdown, keeping headings, emphasis, links, lists, quotes and code.",
      category: "text",
      alsoIn: [],
      keywords: ["html to markdown", "convert html", "html markdown", "md converter"],
      defaults: { text: "<h1>Field Notes</h1><p>A <strong>small</strong> note.</p>", mode: "html" },
      locked: { mode: "html" },
      copy: {
        example: "<h1>Notes</h1><p>A <strong>small</strong> note.</p> → # Notes …",
        howTo: [
          "Paste an HTML fragment or drop a .html file",
          "Leave Keep images on unless you want only their alt text",
          "Copy the Markdown output",
        ],
        faq: [
          {
            q: "Which HTML tags are supported?",
            a: "Headings h1-h6, paragraphs, strong/b, em/i, inline code, pre code blocks, links, images, flat ordered and unordered lists, blockquotes, horizontal rules and br. Script and style contents are dropped; tables and other tags are unwrapped while their text is kept.",
          },
          {
            q: "Is raw HTML passed through?",
            a: "No. Unsupported tags are stripped rather than copied, so script, iframe and event-handler markup cannot survive the conversion.",
          },
        ],
      },
    },
    {
      slug: "markdown-formatter",
      name: "Markdown Formatter",
      description:
        "Tidy Markdown headings, bullets and blank lines while leaving fenced code, inline code and hard line breaks exact.",
      category: "text",
      alsoIn: [],
      keywords: ["markdown formatter", "format markdown", "md tidy", "markdown cleanup"],
      defaults: { text: SAMPLE, mode: "format" },
      locked: { mode: "format" },
      copy: {
        example: "* item → - item, with headings spaced and one blank line between blocks",
        howTo: [
          "Paste Markdown or drop a .md file",
          "Read the tidied headings, bullets and spacing",
          "Copy the formatted Markdown",
        ],
        faq: [
          {
            q: "Does it rewrite code blocks?",
            a: "No. Lines inside fenced code blocks are preserved byte for byte, and inline code spans are left alone. Only prose spacing, heading markers and bullet markers change.",
          },
          {
            q: "Are two trailing spaces kept?",
            a: "Yes. Exactly two trailing spaces are a Markdown hard line break, so they survive; other trailing whitespace is removed.",
          },
        ],
      },
    },
    {
      slug: "markdown-link-extractor",
      name: "Markdown Link Extractor",
      description:
        "List every link, image, reference definition, autolink and bare URL in a Markdown document, without duplicates.",
      category: "text",
      alsoIn: [],
      keywords: ["markdown links", "extract links", "link checker", "md urls"],
      defaults: { text: SAMPLE, mode: "links" },
      locked: { mode: "links" },
      copy: {
        example: "[docs](https://example.com) → https://example.com",
        howTo: [
          "Paste Markdown or drop a .md file",
          "Read the numbered link table and the URL list",
          "Copy the Markdown list into a link checker or notes file",
        ],
        faq: [
          {
            q: "Are links inside code blocks ignored?",
            a: "Yes. Fenced code is skipped, so example links in a code sample are not reported. Inline links elsewhere are read in document order.",
          },
          {
            q: "How are duplicate URLs handled?",
            a: "The first occurrence of a URL wins and later occurrences are omitted. The same URL used as an image and as a link appears once, with the first kind.",
          },
        ],
      },
    },
    {
      slug: "markdown-toc",
      name: "Markdown TOC Generator",
      description:
        "Build a linked Markdown table of contents from headings, with GitHub-style slugs and duplicate suffixes.",
      category: "text",
      alsoIn: [],
      keywords: ["markdown toc", "table of contents", "markdown headings", "generate toc"],
      defaults: { text: SAMPLE, mode: "toc", maxDepth: 3 },
      locked: { mode: "toc" },
      copy: {
        example: "## Contents → - [Contents](#contents)",
        howTo: [
          "Paste a Markdown document or drop a .md file",
          "Choose the deepest heading level to include",
          "Copy the linked contents list",
        ],
        faq: [
          {
            q: "How are anchors generated?",
            a: "Heading text is lowercased, accent-folded, stripped of punctuation and joined with hyphens. Repeated headings get -1, -2 and so on, matching the common GitHub convention.",
          },
          {
            q: "Are headings inside code blocks included?",
            a: "No. Fenced code blocks are skipped, so a shell comment starting with # is not mistaken for a heading.",
          },
        ],
      },
    },
  ],
})
