import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "redact-and-tidy",
  name: "Redact and Tidy Text",
  description: "Mask emails, phone numbers, card numbers and names, then clean up the spacing.",
  category: "security",
  keywords: ["redact text", "remove personal data", "clean pasted text"],
  steps: [
    {
      tool: "text-redactor",
      values: { redactEmails: true, redactPhones: true, redactCards: true, redactNames: true },
    },
    {
      tool: "text-cleaner",
      values: {
        operation: "clean",
        trim: true,
        removeEmpty: true,
        punctuation: true,
        collapseSpaces: true,
        dedupe: true,
        sort: false,
      },
    },
  ],
  copy: {
    howTo: [
      "Paste the text you need to share",
      "Redaction hides the personal details before the cleanup pass",
      "Copy the cleaned text, or save it as a file",
    ],
    faq: [
      {
        q: "Is redaction reversible?",
        a: "No. The masked text is written fresh in this tab, and the original paste is not kept by the recipe.",
      },
      {
        q: "Which details are caught?",
        a: "Email addresses, phone numbers, card-number patterns and capitalised names. Check the result before you publish it.",
      },
    ],
  },
})
