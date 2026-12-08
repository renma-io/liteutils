import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A read-only audio report. The browser decodes the file to float PCM and the
 * job reports levels, channel balance and silent runs; it never writes a new
 * audio file.
 */
export const meta = defineMeta({
  id: "audio-inspector",
  kind: "job",
  icon: "waveform",
  fields: {
    silenceThreshold: F.number("Silence threshold", -45, {
      min: -80,
      max: -10,
      step: 1,
      unit: "dB",
      control: "slider",
      hint: "A frame counts as silent when every channel stays below this level.",
    }),
    minSilence: F.number("Minimum silent run", 0.5, {
      min: 0.05,
      max: 5,
      step: 0.05,
      unit: "s",
      hint: "Shorter gaps are ignored so natural pauses are not reported as dead air.",
    }),
  },
  accepts: {
    tokens: ["audio"],
    mimes: ["audio/*"],
    extensions: [".mp3", ".wav", ".m4a", ".ogg", ".oga", ".opus", ".flac", ".aac", ".weba"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "audio",
  primaryAction: "Inspect audio",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "audio-inspector",
      name: "Audio Inspector",
      description:
        "Read an audio file's duration, channels, peak, RMS, DC offset, clipping and silent runs.",
      category: "media",
      keywords: [
        "audio inspector",
        "audio metadata",
        "check audio levels",
        "peak rms",
        "silence detection",
      ],
      copy: {
        example: "a two-second voice memo → mono, 22,050 Hz, −6.9 dBFS peak, one silent tail",
        howTo: [
          "Drop an audio file",
          "Set the silence threshold and the shortest gap worth reporting",
          "Inspect, then copy the report or adjust the file in an audio editor",
        ],
        faq: [
          {
            q: "Does it measure perceived loudness?",
            a: "No. It reports sample peak, RMS and DC offset from the decoded float PCM. Those are quick technical checks, not LUFS or a broadcast loudness standard; use a dedicated meter when you need EBU R128.",
          },
          {
            q: "Is the file uploaded?",
            a: "No. The browser decodes it in this tab with the Web Audio API, and the report is built from the samples locally.",
          },
          {
            q: "Why does the sample rate differ from the file?",
            a: "The report shows the decoded rate. A compressed file may carry a different container rate, and the browser can resample on decode; use Waveform Image when you need to see the wave shape as well.",
          },
        ],
      },
    },
  ],
})
