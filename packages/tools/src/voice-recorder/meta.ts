import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DURATION = 5
const DEFAULT_QUALITY = "medium"

const QUALITIES = ["high", "medium", "low"] as const
type Quality = (typeof QUALITIES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const qualityOption = (value: string | undefined): Quality =>
  QUALITIES.find((quality) => quality === value?.trim()) ?? DEFAULT_QUALITY

/**
 * Replaces the frozen Voice Note page. It is the one workspace with no input
 * file: the microphone is the source, so there is no batch to run from a
 * recipe or stack. The recording length and quality ids and defaults are the
 * old form's.
 */
export const meta = defineMeta({
  id: "voice-recorder",
  kind: "workspace",
  icon: "mic",
  chain: false,
  fields: {
    duration: F.number("Recording length", DEFAULT_DURATION, {
      min: 1,
      max: 100,
      step: 1,
      unit: "s",
      hint: "Recording starts when you press Record. Allow microphone access first.",
    }),
    quality: F.choice("Quality", DEFAULT_QUALITY, [
      ["high", "High"],
      ["medium", "Medium"],
      ["low", "Low"],
    ]),
  },
  presets: [
    {
      slug: "voice-recorder",
      name: "Voice Recorder",
      description: "Record from your microphone and save the audio.",
      category: "media",
      keywords: ["voice recorder", "record audio", "microphone memo", "voice note", "record voice"],
      defaults: { duration: DEFAULT_DURATION, quality: DEFAULT_QUALITY },
      copy: {
        example: "60s memo → memo.webm",
        howTo: [
          "Allow the microphone when the browser asks",
          "Choose a length and press Record; the timer counts it down",
          "Play the result back, then download it",
        ],
        faq: [
          {
            q: "Where is the recording stored?",
            a: "In memory until you download it.",
          },
          {
            q: "Can this record in the background?",
            a: "No. Keep this tab visible while it records; a hidden tab may pause the timer and the microphone.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    duration: Math.round(clamp(numberOption(options["duration"], DEFAULT_DURATION), 1, 100)),
    quality: qualityOption(options["quality"]),
  }),
})
