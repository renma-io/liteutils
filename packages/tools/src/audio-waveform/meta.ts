import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  return normal === "true" || normal === "on" || normal === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Waveform page. Size, colours and the transparent switch
 * keep their old ids, defaults and ranges for saved recipes.
 */
export const meta = defineMeta({
  id: "audio-waveform",
  kind: "job",
  icon: "waveform",
  fields: {
    width: F.number("Width", 1200, { min: 200, max: 4000, step: 10, unit: "px" }),
    height: F.number("Height", 320, { min: 80, max: 2000, step: 10, unit: "px" }),
    color: F.color("Waveform color", "#211D17"),
    background: F.color("Background", "#F4F0E8"),
    transparent: F.toggle("Transparent background", true),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "audio",
  primaryAction: "Render",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "audio-waveform",
      name: "Waveform Image",
      description: "Draw a clean waveform PNG from any audio file, with your own colours and size.",
      category: "media",
      keywords: ["waveform image", "audio waveform", "sound wave png", "audio visualizer"],
      copy: {
        example: "track.mp3 → 1200 × 320 waveform.png",
        howTo: [
          "Drop an audio file, or a video with sound",
          "Pick the size, waveform colour and background",
          "Render, then download the PNG",
        ],
        faq: [
          {
            q: "Can the background be transparent?",
            a: "Yes. Leave the transparent switch on for a PNG with an alpha channel.",
          },
          {
            q: "Is the waveform a measured view?",
            a: "It draws the actual sample peaks across each column, so quiet and loud sections keep their shape.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    width: clamp(Math.round(numberOption(options["width"], 1200)), 200, 4000),
    height: clamp(Math.round(numberOption(options["height"], 320)), 80, 2000),
    color: options["color"]?.trim() || "#211D17",
    background: options["background"]?.trim() || "#F4F0E8",
    transparent: booleanOption(options["transparent"], true),
  }),
})
