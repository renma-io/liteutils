import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = ["capital of France? | Paris", "largest planet? | Jupiter", "2 + 2 | 4"].join("\n")

/**
 * Replaces the legacy `flashcards` page. One line is one card, split at the
 * first separator; the preview receipt keeps the old wording byte for byte.
 */
export const meta = defineMeta({
  id: "flashcards",
  kind: "compute",
  layout: "split-text",
  icon: "copy",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Cards", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One card per line, such as question | answer",
    }),
    separator: F.text("Card separator", "|", {
      hint: "Each line becomes one card. The first separator splits question from answer.",
    }),
  },
  presets: [
    {
      slug: "flashcards",
      name: "Study Cards",
      description:
        "Turn one question and answer per line into a clean study deck preview with a skipped-line count.",
      category: "text",
      keywords: ["study cards", "flashcards", "question answer", "deck", "study notes"],
      legacySlugs: [],
      copy: {
        example: "capital of France? | Paris → card 1, with the answer on the next line",
        howTo: [
          "Paste one question and answer per line",
          "Keep the separator as |, or choose another character first",
          "Review the deck table and copy the preview into your notes",
        ],
        faq: [
          {
            q: "Does it save my deck?",
            a: "Only in this tab until you copy it or clear the page. Nothing is stored on a server, and there is no account to sign into.",
          },
          {
            q: "What happens to a line without a separator?",
            a: "It is skipped. The preview counts skipped lines so a missing pipe is easy to spot.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    separator:
      options["separator"] === undefined || options["separator"].length === 0
        ? "|"
        : options["separator"],
  }),
})
