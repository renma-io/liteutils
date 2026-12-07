import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "podcast-episode",
  name: "Podcast Episode Prep",
  description:
    "Trim a recording to the useful section, then level it to a steady peak for publishing.",
  category: "media",
  keywords: ["trim podcast audio", "normalize podcast", "prepare audio episode"],
  steps: [
    { tool: "extract-audio", values: { start: 0, end: 0 }, ask: ["start", "end"] },
    { tool: "normalize-audio", values: { targetPeak: -1 } },
  ],
  output: { naming: "{name}.wav" },
  copy: {
    howTo: [
      "Drop an audio or video recording",
      "Set the start and end seconds, or keep 0 to use the whole file",
      "Run, then download the normalized WAV",
    ],
    faq: [
      {
        q: "Does it remove background noise?",
        a: "No. It trims the recording and levels the peak only; noise reduction is a separate job for another day.",
      },
      {
        q: "Which formats can I drop?",
        a: "Common audio and video files such as MP3, WAV, M4A, MP4 and WebM. The audio is written as a WAV.",
      },
    ],
  },
})
