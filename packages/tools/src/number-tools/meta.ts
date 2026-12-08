import { F, defineMeta } from "@liteutils/toolkit"

const CURRENCY_OPTIONS = [
  ["USD", "US dollars"],
  ["EUR", "Euros"],
  ["GBP", "Pounds"],
  ["INR", "Rupees"],
] as const

/**
 * One compute implementation for spelling numbers. Roman numeral conversion
 * already lives on the existing `roman-numeral-converter` implementation, so
 * the inventory's `roman-numerals` row is a second preset there rather than a
 * duplicate of the same field pair.
 */
export const meta = defineMeta({
  id: "number-tools",
  kind: "compute",
  layout: "form",
  icon: "hash",
  output: "text",
  fields: {
    value: F.text("Value", "1234.56", {
      primary: true,
      placeholder: "1234.56",
      hint: "Digits with an optional decimal point. Grouping commas and a leading currency symbol are ignored.",
    }),
    style: F.choice(
      "Style",
      "standard",
      [
        ["standard", "Standard"],
        ["cheque", "Cheque"],
      ],
      { control: "segmented" },
    ),
    currency: F.choice("Currency", "USD", CURRENCY_OPTIONS, {
      control: "select",
      visibleWhen: { field: "style", is: ["cheque"] },
      hint: "Only used by the cheque style.",
    }),
  },
  presets: [
    {
      slug: "amount-in-words",
      name: "Amount in Words (Cheque Writer)",
      description: "Write a cheque amount in words with a currency and a two-digit cents fraction.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "amount in words",
        "cheque writer",
        "number to words for cheque",
        "dollars and cents in words",
      ],
      defaults: {
        value: "1234.56",
        style: "cheque",
        currency: "USD",
      },
      locked: { style: "cheque" },
      copy: {
        example: "1,234.56 USD → One Thousand Two Hundred Thirty-Four Dollars and 56/100",
        howTo: [
          "Enter the amount, without a currency symbol",
          "Choose the currency",
          "Copy the written amount onto the cheque",
        ],
        faq: [
          {
            q: "How many decimal places are allowed?",
            a: "Two. The fraction becomes the cents part of the cheque, so 12.5 is written as 12 dollars and 50/100.",
          },
          {
            q: "Are negative amounts supported?",
            a: "No. A cheque amount must be zero or more; a negative value returns a notice instead of a misleading spelling.",
          },
        ],
      },
    },
    {
      slug: "number-to-words",
      name: "Number to Words",
      description:
        "Spell a whole or decimal number in English words, including negative values and long digit strings.",
      category: "utilities",
      alsoIn: [],
      keywords: ["number to words", "spell a number", "number in english", "decimal number words"],
      defaults: { value: "1234", style: "standard", currency: "USD" },
      locked: { style: "standard" },
      copy: {
        example: "1234.56 → one thousand two hundred thirty-four point five six",
        howTo: [
          "Enter a number with an optional decimal point",
          "Read the English spelling",
          "Copy the words into a document or invoice",
        ],
        faq: [
          {
            q: "How are decimals spoken?",
            a: "The integer part uses normal number words, then “point”, then each decimal digit separately: 0.25 becomes zero point two five.",
          },
          {
            q: "How large can the number be?",
            a: "Up to 999 quadrillion. Beyond that the words become hard to read, so the page returns a notice rather than an error.",
          },
        ],
      },
    },
  ],
})
