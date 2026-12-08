import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "pear\napple\nbanana\ncherry"

const FORMAT_OPTIONS = [
  ["dot", "1. Item"],
  ["colon", "1: Item"],
  ["paren", "1) Item"],
  ["tab", "1\tItem"],
] as const

/**
 * Two line-order transforms that share the same editor. Numbering starts at
 * any integer and can pad to the width of the last number; reversal keeps the
 * whole document and only changes the order of the lines.
 */
export const meta = defineMeta({
  id: "line-tools",
  kind: "compute",
  layout: "split-text",
  icon: "list",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    mode: F.choice(
      "Operation",
      "number",
      [
        ["number", "Number lines"],
        ["reverse", "Reverse lines"],
      ],
      { control: "segmented", hint: "Each preset locks one operation." },
    ),
    text: F.text("Lines", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One line per row, or drop a .txt or .md file",
    }),
    start: F.number("Start at", 1, {
      min: 0,
      max: 1_000_000,
      step: 1,
      visibleWhen: { field: "mode", is: ["number"] },
      hint: "The first line gets this number and later lines count up.",
    }),
    format: F.choice("Separator", "dot", FORMAT_OPTIONS, {
      control: "select",
      visibleWhen: { field: "mode", is: ["number"] },
    }),
    pad: F.toggle("Pad to equal width", true, {
      visibleWhen: { field: "mode", is: ["number"] },
      hint: "Line 9 becomes 09 when the last line is 10 or higher.",
    }),
  },
  presets: [
    {
      slug: "line-numbers",
      name: "Line Numbers",
      description:
        "Add a running number to every line, with a start value, separator and optional padding.",
      category: "text",
      alsoIn: [],
      keywords: ["line numbers", "number lines", "add line numbers", "numbered list"],
      locked: { mode: "number" },
      defaults: { mode: "number", start: 1, format: "dot", pad: true },
      copy: {
        example: "pear, apple, banana → 1. pear, 2. apple, 3. banana",
        howTo: [
          "Paste one line per row, or drop a .txt or .md file",
          "Set the first number, the separator and whether to pad",
          "Copy the numbered lines",
        ],
        faq: [
          {
            q: "Does numbering count blank lines?",
            a: "Yes. Every row in the text gets a number, including an empty row, so the number matches the line's position in the original.",
          },
          {
            q: "Can I start at zero or another number?",
            a: "Yes. Start at accepts 0 and positive integers up to one million. The count still goes up by one per line.",
          },
        ],
      },
    },
    {
      slug: "reverse-lines",
      name: "Reverse Lines",
      description:
        "Flip the order of lines so the last line becomes first, keeping every line and its text.",
      category: "text",
      alsoIn: [],
      keywords: ["reverse lines", "flip line order", "backwards lines", "invert list order"],
      locked: { mode: "reverse" },
      defaults: { mode: "reverse" },
      copy: {
        example: "alpha, beta, gamma → gamma, beta, alpha",
        howTo: [
          "Paste the list or drop a text file",
          "The last line moves to the top and the first to the bottom",
          "Copy the reversed list",
        ],
        faq: [
          {
            q: "Does it reverse the characters too?",
            a: "No. Each line stays exactly as written; only the order of whole lines changes.",
          },
          {
            q: "Is a final newline kept?",
            a: "Yes. When the input ends with a newline, the reversed output does too, so the file still ends cleanly.",
          },
        ],
      },
    },
  ],
})
