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
      alsoIn: [],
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
    {
      slug: "roman-numerals",
      name: "Roman Numerals",
      description:
        "Translate between Arabic numbers and Roman numerals from 1 to 3999 in either direction.",
      category: "utilities",
      alsoIn: [],
      keywords: ["roman numerals", "roman numeral translation", "latin numbers", "roman converter"],
      defaults: { value: "1994" },
      copy: {
        example: "1994 ↔ MCMXCIV",
        howTo: [
          "Choose Number → Roman or Roman → number",
          "Enter a value between 1 and 3999",
          "Read the other form and its standard spelling",
        ],
        faq: [
          {
            q: "Can I paste a lower-case numeral?",
            a: "Yes. Letters are read case-insensitively and the result is shown in upper case.",
          },
          {
            q: "Does it accept additive forms such as VIIII?",
            a: "No. Only the standard subtractive spelling is accepted, so nine is IX and four is IV. A rejected value shows the correct form.",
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
