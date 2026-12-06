import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "Ada Lovelace can be reached at ada@example.com or +1 202 555 0147.",
  "Card on file: 4111 1111 1111 1111.",
].join("\n")

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `text-redactor` page. It is the first step of the v1
 * "Redact and tidy" starter, so the receipt and replacement order stay byte
 * for byte identical to the frozen implementation.
 */
export const meta = defineMeta({
  id: "text-redactor",
  kind: "compute",
  layout: "split-text",
  icon: "eye-off",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Paste the text you want to redact first",
    }),
    redactEmails: F.toggle("Email addresses", true),
    redactPhones: F.toggle("Phone numbers", true),
    redactCards: F.toggle("Card numbers", true),
    redactNames: F.toggle("Names", true),
  },
  presets: [
    {
      slug: "text-redactor",
      name: "Text Redactor",
      description:
        "Black out emails, phone numbers, card numbers and personal names before sharing a piece of text.",
      category: "security",
      keywords: [
        "text redactor",
        "redact email",
        "hide phone number",
        "mask card number",
        "remove names",
      ],
      legacySlugs: [],
      copy: {
        example: "ada@example.com → [email]; Ada Lovelace → [name]",
        howTo: [
          "Paste the text you want to share",
          "Choose which kinds of detail to replace",
          "Copy the redacted text; the original is left in the box",
        ],
        faq: [
          {
            q: "Can I restore the redaction?",
            a: "No. The page replaces the original values in the result, so keep the original text somewhere safe if you may need it again.",
          },
          {
            q: "How are names detected?",
            a: "Capitalised two- or three-word names are matched, with common sentence starters and months skipped. A title such as Dr or Prof is handled too. Check the result before sharing because a name the pattern does not recognise stays visible.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    redactEmails: asBoolean(options["redactEmails"], true),
    redactPhones: asBoolean(options["redactPhones"], true),
    redactCards: asBoolean(options["redactCards"], true),
    redactNames: asBoolean(options["redactNames"], true),
  }),
})
