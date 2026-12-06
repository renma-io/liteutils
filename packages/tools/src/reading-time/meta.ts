import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "Reading speed is personal. A quiet page should move at a comfortable pace, with room for a second look.",
  "",
  "This sample gives the estimate something to chew on, but it is still only a guide. Adjust the words-per-minute fields to match your own pace.",
].join("\n")

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/**
 * Replaces the legacy `reading-time` page. The inventory groups it under a
 * future `text-analyzer`, but it stays a standalone implementation for now so
 * the reading and speaking fields keep their own result contract.
 */
export const meta = defineMeta({
  id: "reading-time",
  kind: "compute",
  layout: "split-text",
  icon: "clock",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    wpm: F.number("Reading speed", 200, {
      min: 50,
      max: 1000,
      step: 10,
      unit: "wpm",
      hint: "200 words per minute is a comfortable adult reading pace.",
    }),
    speakingWpm: F.number("Speaking speed", 130, {
      min: 50,
      max: 500,
      step: 10,
      unit: "wpm",
      hint: "130 words per minute is a relaxed speaking pace.",
    }),
  },
  presets: [
    {
      slug: "reading-time",
      name: "Reading Time",
      description:
        "Estimate how long a piece takes to read and to speak, using adjustable words-per-minute speeds.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "reading time",
        "words to minutes",
        "speaking time",
        "read aloud estimate",
        "wpm calculator",
      ],
      legacySlugs: [],
      copy: {
        example: "500 words at 200 wpm → about 2 min 30 sec to read",
        howTo: [
          "Paste the text or drop a .txt or .md file",
          "Set your reading speed, and the speaking speed for a read-aloud",
          "Read the two estimates and the word count",
        ],
        faq: [
          {
            q: "What reading speed is used?",
            a: "The reading field starts at 200 words per minute and the speaking field at 130. Both are adjustable, and the estimate rounds to the nearest second.",
          },
          {
            q: "Does punctuation count as a word?",
            a: "No. Words are runs of letters and numbers, with apostrophes and hyphens inside a word kept together. Punctuation alone is not counted.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    wpm: clamp(numberOption(options["wpm"], 200), 50, 1000),
    speakingWpm: clamp(numberOption(options["speakingWpm"], 130), 50, 500),
  }),
})
