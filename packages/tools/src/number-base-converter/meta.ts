import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "number-base-converter",
  kind: "compute",
  layout: "form",
  icon: "hash",
  output: "text",
  fields: {
    value: F.text("Value", "255", {
      placeholder: "255 or ff",
      hint: "Letters A–Z are digits above 9. Prefixes such as 0x, 0b and 0o are accepted.",
    }),
    fromBase: F.number("From base", 10, { min: 2, max: 36, step: 1 }),
    toBase: F.number("To base", 16, { min: 2, max: 36, step: 1 }),
  },
  presets: [
    {
      slug: "number-base-converter",
      name: "Number Base Converter",
      description:
        "Convert whole numbers between binary, octal, decimal, hexadecimal and any base from 2 to 36.",
      category: "developer",
      keywords: [
        "number base converter",
        "binary to decimal",
        "hex converter",
        "octal converter",
        "base 36",
      ],
      legacySlugs: [],
      copy: {
        example: "255 in base 10 → ff in base 16",
        howTo: [
          "Enter the number and the base it is written in",
          "Choose the base you want",
          "Read the converted value and the common-base table",
        ],
        faq: [
          {
            q: "Does it handle large integers?",
            a: "Yes. Conversion uses BigInt, so values beyond the safe integer range keep every digit.",
          },
          {
            q: "Which digits are allowed above 9?",
            a: "Letters A through Z stand for digits 10 through 35. Both upper and lower case are accepted in the input.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    value: options["value"] ?? "255",
    fromBase: numberOption(options["fromBase"], 10),
    toBase: numberOption(options["toBase"], 16),
  }),
})
