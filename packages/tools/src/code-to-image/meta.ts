import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_CODE = [
  'type Greeting = { name: string; locale: "en" | "fr" }',
  "",
  "export const greet = ({ name, locale }: Greeting): string =>",
  '  locale === "fr" ? `Bonjour, ${name} !` : `Hello, ${name}!`',
].join("\n")

/**
 * A rendered image is a file product, so this is a job even though its input is
 * text rather than a required upload. It runs on the main thread because the
 * renderer uses a canvas and the system monospace font; no font or highlighter
 * is fetched.
 */
export const meta = defineMeta({
  id: "code-to-image",
  kind: "job",
  icon: "code",
  fields: {
    code: F.text("Code", SAMPLE_CODE, {
      multiline: true,
      mono: true,
      placeholder: "Paste a snippet, or drop a text file",
      acceptFiles: [".txt", ".md", ".js", ".mjs", ".ts", ".tsx", ".json", ".sql", ".py", ".sh"],
    }),
    language: F.choice(
      "Language",
      "typescript",
      [
        ["plain", "Plain text"],
        ["typescript", "TypeScript"],
        ["javascript", "JavaScript"],
        ["json", "JSON"],
        ["sql", "SQL"],
        ["python", "Python"],
        ["bash", "Shell"],
        ["css", "CSS"],
        ["html", "HTML"],
        ["yaml", "YAML"],
        ["markdown", "Markdown"],
      ],
      { control: "select" },
    ),
    theme: F.choice(
      "Theme",
      "dark",
      [
        ["dark", "Dark"],
        ["light", "Light"],
      ],
      { control: "segmented" },
    ),
    fontSize: F.number("Font size", 16, { min: 10, max: 40, step: 1, unit: "px" }),
    padding: F.number("Padding", 32, { min: 8, max: 120, step: 4, unit: "px" }),
    lineNumbers: F.toggle("Line numbers", true),
  },
  accepts: {
    tokens: ["text"],
    mimes: ["text/*", "application/json", "application/xml", "application/javascript"],
    extensions: [
      ".txt",
      ".md",
      ".js",
      ".mjs",
      ".ts",
      ".tsx",
      ".json",
      ".sql",
      ".py",
      ".sh",
      ".css",
      ".html",
      ".yml",
      ".yaml",
    ],
    multiple: false,
    min: 0,
  },
  primaryAction: "Render",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "code-to-image",
      name: "Code to Image",
      description:
        "Turn a code snippet into a PNG with line numbers and local syntax colouring, without a screenshot.",
      category: "developer",
      alsoIn: ["design", "social"],
      keywords: [
        "code to image",
        "code screenshot",
        "snippet image",
        "code png",
        "share code picture",
      ],
      copy: {
        example: "A TypeScript function → a 720 × 148 dark PNG with numbered lines",
        howTo: [
          "Paste the snippet, or drop a text file",
          "Pick the language, theme, font size and padding",
          "Press Render, then download the PNG",
        ],
        faq: [
          {
            q: "Does it load a font or a syntax theme from the internet?",
            a: "No. The image uses the monospace font already installed on your device, and the colouring comes from a small built-in lexer. The page makes no font or library request.",
          },
          {
            q: "Why is the image not prerendered?",
            a: "The renderer needs a canvas and your device's font metrics. The PNG is produced in this tab when you press Render, so a static page cannot show the final image.",
          },
          {
            q: "What happens to a very long snippet?",
            a: "The renderer keeps the first 300 lines and adds a truncation line. Very tall or very wide canvases are refused with a notice rather than producing a blank file.",
          },
        ],
      },
    },
  ],
})
