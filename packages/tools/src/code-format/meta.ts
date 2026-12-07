import { F, defineMeta } from "@liteutils/toolkit"

const CSS_SAMPLE = [
  "/* Cards */",
  ".card, .card > a {",
  '  content: "a  b; }";',
  "  background: url(data:image/svg+xml;utf8,<svg></svg>);",
  "  width: calc(100% - 2px);",
  "}",
].join("\n")

const HTML_SAMPLE = [
  "<div>",
  "  <p>Hello <strong>world</strong>!</p>",
  "  <pre>  keep  this",
  "  exactly  </pre>",
  "</div>",
].join("\n")

const INDENT_OPTIONS = [
  ["2", "2 spaces"],
  ["4", "4 spaces"],
] as const

export const meta = defineMeta({
  id: "code-format",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("Source", CSS_SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".css", ".html", ".htm", ".txt"],
      placeholder: "Paste CSS or HTML, or drop a .css or .html file",
    }),
    language: F.choice("Language", "css", [
      ["css", "CSS"],
      ["html", "HTML"],
    ]),
    operation: F.choice("Operation", "format", [
      ["format", "Format"],
      ["minify", "Minify"],
    ]),
    indent: F.choice("Indentation", "2", INDENT_OPTIONS, {
      visibleWhen: { field: "operation", is: ["format"] },
    }),
  },
  presets: [
    {
      slug: "css-formatter",
      name: "CSS Formatter",
      description:
        "Indent CSS rules, align declarations and keep quoted strings, data URLs and calc spacing exactly as written.",
      category: "developer",
      alsoIn: ["design"],
      keywords: ["css formatter", "beautify css", "format stylesheet", "css indent"],
      defaults: { text: CSS_SAMPLE, language: "css", operation: "format", indent: "2" },
      locked: { language: "css", operation: "format" },
      copy: {
        example: ".a{color:red} → .a {\\n  color: red;\\n}",
        howTo: [
          "Paste a stylesheet or drop a .css file",
          "Choose two or four spaces",
          "Copy the indented CSS",
        ],
        faq: [
          {
            q: "Does it rewrite values?",
            a: "No. Strings, url() data values and calc() expressions are copied as tokens; only whitespace between rules and declarations is rebuilt.",
          },
          {
            q: "Why is a pseudo-selector colon left alone?",
            a: "Colons in selectors such as a:hover are not declaration separators, so the formatter keeps them tight while adding a space after declaration colons.",
          },
        ],
      },
    },
    {
      slug: "css-minifier",
      name: "CSS Minifier",
      description:
        "Shrink CSS by removing comments and unnecessary whitespace while preserving strings, url() data and calc operators.",
      category: "developer",
      alsoIn: [],
      keywords: ["css minifier", "minify css", "compress css", "smaller stylesheet"],
      defaults: { text: CSS_SAMPLE, language: "css", operation: "minify" },
      locked: { language: "css", operation: "minify" },
      copy: {
        example: "/* note */ .a { color: red; } → .a{color:red}",
        howTo: [
          "Paste CSS or drop a .css file",
          "Minify the stylesheet",
          "Copy or download the smaller CSS",
        ],
        faq: [
          {
            q: "Are comments removed?",
            a: "Normal comments are dropped. License comments starting with /*! are kept so attribution survives minification.",
          },
          {
            q: "Can minifying break calc()?",
            a: "No. Whitespace around + and - inside calc() is meaningful and is preserved; only spaces around rule punctuation are removed.",
          },
        ],
      },
    },
    {
      slug: "html-formatter",
      name: "HTML Formatter",
      description:
        "Indent block HTML structure while keeping script, style, pre and textarea contents byte for byte.",
      category: "developer",
      alsoIn: [],
      keywords: ["html formatter", "beautify html", "format html", "html indent"],
      defaults: { text: HTML_SAMPLE, language: "html", operation: "format", indent: "2" },
      locked: { language: "html", operation: "format" },
      copy: {
        example: "<div><p>Hi</p></div> → an indented block tree",
        howTo: [
          "Paste HTML or drop a .html file",
          "Choose two or four spaces",
          "Copy the indented markup",
        ],
        faq: [
          {
            q: "Does it reformat JavaScript inside script tags?",
            a: "No. The whole script element is copied as raw content, so strings and whitespace keep their exact meaning.",
          },
          {
            q: "Are inline elements put on their own lines?",
            a: "No. Block tags get lines and indentation; inline tags and their text stay in the flow so a sentence is not split into fragments.",
          },
        ],
      },
    },
    {
      slug: "html-minifier",
      name: "HTML Minifier",
      description:
        "Remove comments and collapse inter-tag whitespace while preserving pre, textarea, script and style contents.",
      category: "developer",
      alsoIn: [],
      keywords: ["html minifier", "minify html", "compress html", "smaller html"],
      defaults: { text: HTML_SAMPLE, language: "html", operation: "minify" },
      locked: { language: "html", operation: "minify" },
      copy: {
        example: "<div>  <p>Hi</p>  </div> → <div><p>Hi</p></div>",
        howTo: [
          "Paste HTML or drop a .html file",
          "Minify the markup",
          "Copy or download the smaller HTML",
        ],
        faq: [
          {
            q: "Does it remove the space between two spans?",
            a: "No. Whitespace between inline elements can separate words, so a single space is kept there. Whitespace next to block tags is removed.",
          },
          {
            q: "Which contents are never touched?",
            a: "pre, textarea, script and style elements are copied exactly, including indentation and line breaks, because their whitespace is part of the content.",
          },
        ],
      },
    },
  ],
})
