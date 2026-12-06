import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, Math.floor(value)))

/**
 * Replaces the legacy `lorem-ipsum` page. The frozen generator is
 * deterministic: it cycles the classic sentence list instead of drawing random
 * words, so this port does not use the context random source.
 */
export const meta = defineMeta({
  id: "lorem-ipsum",
  kind: "compute",
  layout: "form",
  icon: "text",
  output: "text",
  fields: {
    paragraphs: F.number("Paragraphs", 3, { min: 1, max: 50, step: 1 }),
    sentencesPerParagraph: F.number("Sentences per paragraph", 4, {
      min: 1,
      max: 20,
      step: 1,
    }),
  },
  presets: [
    {
      slug: "lorem-ipsum",
      name: "Lorem Ipsum",
      description:
        "Generate classic Lorem Ipsum paragraphs with a chosen sentence count, ready to paste into a layout.",
      category: "text",
      keywords: ["lorem ipsum", "placeholder text", "filler text", "dummy text", "design copy"],
      legacySlugs: [],
      copy: {
        example: "3 paragraphs, 4 sentences each → 12 sentences of filler text",
        howTo: [
          "Set how many paragraphs you need",
          "Set the sentences in each paragraph",
          "Copy the filler text into a mockup or draft",
        ],
        faq: [
          {
            q: "Is it real Latin?",
            a: "It is classic filler text, not a translation. The sentences are scrambled Latin-looking copy used to show typography and layout.",
          },
          {
            q: "Is the same text generated every time?",
            a: "Yes. This tool cycles a fixed sentence list, so the same paragraph and sentence counts always give the same filler text.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    paragraphs: clamp(numberOption(options["paragraphs"], 3), 1, 50),
    sentencesPerParagraph: clamp(numberOption(options["sentencesPerParagraph"], 4), 1, 20),
  }),
})
