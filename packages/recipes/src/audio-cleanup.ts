import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "audio-cleanup",
  name: "Audio Cleanup",
  description:
    "Remove long silent gaps, level the peak, then trim the recording to the section you want.",
  category: "media",
  keywords: ["clean up audio", "remove silence", "normalize audio", "trim recording", "podcast"],
  steps: [
    { tool: "remove-silence", values: { threshold: -45, minSilence: 0.5 } },
    { tool: "normalize-audio", values: { targetPeak: -1 } },
    { tool: "audio-trimmer", values: { start: 0, end: 0 } },
  ],
  output: { naming: "{name}.wav" },
  copy: {
    example: "a 45 s voice take with two pauses → a tightened, levelled WAV",
    howTo: [
      "Drop an audio file, or a video with a soundtrack",
      "Remove silence with the default threshold, then normalize the peak",
      "Set the trim start and end, or keep 0 to retain the whole cleaned clip",
    ],
    faq: [
      {
        q: "Does this remove background noise?",
        a: "No. It removes long quiet gaps, levels the peak and trims the ends. Continuous hiss or room tone is a different job.",
      },
      {
        q: "Why trim after normalizing?",
        a: "Normalization uses the loudest peak in the whole recording, so the level stays consistent and the final trim only selects the section you want to keep.",
      },
    ],
  },
})
