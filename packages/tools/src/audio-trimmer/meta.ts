import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const isMode = (value: string | undefined): value is "trim" | "fade" | "volume" =>
  value === "trim" || value === "fade" || value === "volume"

/**
 * Replaces the frozen Sound Trim page as a workspace. Start and end keep
 * their ids, defaults and 0.1-second steps; end 0 still means "the rest of the
 * audio", and the output stays a WAV at the source sample rate. The fade and
 * volume fields are additive and neutral by default, so the trim preset keeps
 * exactly the old output.
 */
export const meta = defineMeta({
  id: "audio-trimmer",
  kind: "workspace",
  icon: "waveform",
  fields: {
    mode: F.choice(
      "Mode",
      "trim",
      [
        ["trim", "Trim"],
        ["fade", "Fade"],
        ["volume", "Volume"],
      ],
      { control: "select" },
    ),
    start: F.number("Start", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["trim", "fade"] },
    }),
    end: F.number("End", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["trim", "fade"] },
      hint: "Use 0 to keep everything after the start.",
    }),
    fadeIn: F.number("Fade in", 0, {
      min: 0,
      max: 60,
      step: 0.1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["fade"] },
      hint: "The first samples ramp up from silence over this length.",
    }),
    fadeOut: F.number("Fade out", 0, {
      min: 0,
      max: 60,
      step: 0.1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["fade"] },
      hint: "The last samples ramp down to silence over this length.",
    }),
    volume: F.number("Volume", 100, {
      min: 0,
      max: 200,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["volume"] },
      hint: "100% keeps the source level; higher values may clip peaks.",
    }),
  },
  accepts: {
    tokens: ["audio", "video"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "audio",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "audio-trimmer",
      name: "Audio Trimmer",
      description: "Cut a section of audio and save it as WAV.",
      category: "media",
      keywords: ["trim audio", "cut audio", "audio trimmer", "trim wav", "clip audio"],
      defaults: { start: 0, end: 0 },
      locked: { mode: "trim" },
      copy: {
        example: "00:05–00:20 → voice.wav",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Set a start and end, or leave the end at 0 to keep the rest",
          "Trim, then download the WAV",
        ],
        faq: [
          {
            q: "Does it keep the sample rate?",
            a: "Yes.",
          },
          {
            q: "Is the audio recompressed?",
            a: "No. The selected samples are written into an uncompressed 16-bit WAV.",
          },
        ],
      },
    },
    {
      slug: "audio-fade",
      name: "Audio Fade In / Out",
      description:
        "Ramp the start and end of an audio section from or to silence, then save the WAV.",
      category: "media",
      keywords: ["audio fade", "fade in", "fade out", "fade audio", "smooth audio ends"],
      defaults: { start: 0, end: 0, fadeIn: 1, fadeOut: 1 },
      locked: { mode: "fade" },
      copy: {
        example: "1 s fade in and 1 s fade out → a softer voice clip",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Set the fade lengths and, if needed, a start and end section",
          "Apply the fades, then download the WAV",
        ],
        faq: [
          {
            q: "What happens when the fades overlap?",
            a: "Each fade is clamped to the selected section, and an overlap multiplies the two ramps. That keeps the result quiet rather than letting one fade cancel the other.",
          },
          {
            q: "Does fading re-encode the audio?",
            a: "No. The samples are scaled in place and written to an uncompressed 16-bit WAV, so the sample rate and channel count stay as they were.",
          },
        ],
      },
    },
    {
      slug: "audio-volume",
      name: "Change Audio Volume",
      description: "Raise or lower an audio file's level from 0% to 200% and save it as WAV.",
      category: "media",
      keywords: ["change audio volume", "audio volume", "louder audio", "quieter audio", "gain"],
      defaults: { volume: 50 },
      locked: { mode: "volume" },
      copy: {
        example: "100% → 50% halves every sample",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Choose a volume from 0% (silence) to 200%",
          "Apply, then download the new WAV",
        ],
        faq: [
          {
            q: "Why does 200% sound distorted?",
            a: "Samples above the WAV range are clipped at the limit. Lower the volume or normalize the source when the peaks are already near full scale.",
          },
          {
            q: "Is the original file changed?",
            a: "No. The level is applied to a new copy; the source stays untouched.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: isMode(options["mode"]) ? options["mode"] : "trim",
    start: Math.max(0, numberOption(options["start"], 0)),
    end: Math.max(0, numberOption(options["end"], 0)),
    fadeIn: Math.min(60, Math.max(0, numberOption(options["fadeIn"], 0))),
    fadeOut: Math.min(60, Math.max(0, numberOption(options["fadeOut"], 0))),
    volume: Math.min(200, Math.max(0, Math.round(numberOption(options["volume"], 100)))),
  }),
})
