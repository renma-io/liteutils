import { F, defineMeta } from "@liteutils/toolkit"

const MODES = ["number-to-roman", "roman-to-number"] as const
type Mode = (typeof MODES)[number]

const modeOf = (value: string | undefined): Mode =>
  MODES.find((mode) => mode === value) ?? "number-to-roman"

export const meta = defineMeta({
  id: "roman-numeral-converter",
  kind: "compute",
  layout: "form",
  icon: "type",
  output: "text",
  fields: {
    mode: F.choice("Direction", "number-to-roman", [
      ["number-to-roman", "Number → Roman"],
      ["roman-to-number", "Roman → number"],
    ]),
    value: F.text("Value", "2026", {
      placeholder: "2026 or MMXXVI",
      hint: "Range 1–3999. Letters are read case-insensitively.",
    }),
  },
  presets: [
    {
      slug: "roman-numeral-converter",
      name: "Roman Numeral Converter",
      description:
        "Convert numbers from 1 to 3999 into Roman numerals and back, with a standard-form check.",
      category: "utilities",
      keywords: [
        "roman numeral converter",
        "number to roman",
        "roman to number",
        "roman numerals",
        "MMXXVI",
      ],
      legacySlugs: [],
      copy: {
        example: "2026 → MMXXVI · MMMCMXCIX → 3999",
        howTo: [
          "Choose whether to convert a number or a Roman numeral",
          "Enter a value between 1 and 3999",
          "Read the result and the standard subtractive form",
        ],
        faq: [
          {
            q: "Which range is supported?",
            a: "The converter covers 1 to 3999. standard Roman numerals do not have a zero, and larger values traditionally used overbars or other notation.",
          },
          {
            q: "Why is IIII rejected?",
            a: "The converter accepts the standard subtractive form only. Four is IV, nine is IX, and forty is XL; repeated or non-canonical spellings get a notice showing the standard form.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: modeOf(options["mode"]),
    value: options["value"] ?? "2026",
  }),
})
