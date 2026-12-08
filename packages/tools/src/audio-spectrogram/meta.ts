import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A local STFT spectrogram. The FFT is a small radix-2 implementation in the
 * implementation chunk, so this page adds no dependency and no network call.
 */
export const meta = defineMeta({
  id: "audio-spectrogram",
  kind: "job",
  icon: "waveform",
  fields: {
    width: F.number("Width", 1200, { min: 400, max: 3000, step: 10, unit: "px" }),
    height: F.number("Height", 500, { min: 200, max: 1600, step: 10, unit: "px" }),
    fftSize: F.choice(
      "FFT size",
      "2048",
      [
        ["1024", "1024 · fast"],
        ["2048", "2048 · balanced"],
        ["4096", "4096 · detailed"],
      ],
      { control: "segmented", hint: "A larger window resolves lower frequencies but smears time." },
    ),
    maxFrequency: F.number("Top frequency", 8000, {
      min: 1000,
      max: 22_050,
      step: 100,
      unit: "Hz",
      hint: "The top of the image; lower it to inspect speech and music detail.",
    }),
    gain: F.number("Gain", 0, {
      min: -24,
      max: 24,
      step: 1,
      unit: "dB",
      hint: "Lift quiet detail or pull down a hot mix before the colour scale.",
    }),
    scheme: F.choice(
      "Colour",
      "magma",
      [
        ["magma", "Magma"],
        ["ice", "Ice"],
        ["mono", "Mono"],
      ],
      { control: "segmented" },
    ),
    outputName: F.text("Output name", "spectrogram.png"),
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
  primaryAction: "Render spectrogram",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "audio-spectrogram",
      name: "Audio Spectrogram",
      description:
        "Render a local audio spectrogram image with a chosen FFT size, frequency range and colour map.",
      category: "media",
      keywords: [
        "audio spectrogram",
        "spectrogram generator",
        "audio frequency image",
        "stft visualizer",
        "sound spectrum",
      ],
      copy: {
        example: "a two-second tone → a 1200 × 500 spectrogram with a bright line at 440 Hz",
        howTo: [
          "Drop an audio file",
          "Choose the size, FFT size and top frequency",
          "Render, then download the PNG",
        ],
        faq: [
          {
            q: "What do the axes show?",
            a: "Time runs left to right and frequency runs bottom to top, up to the Top frequency setting. Colour is level on a −90 to 0 dB scale after the gain; brighter is louder.",
          },
          {
            q: "What does FFT size change?",
            a: "A larger window has finer frequency resolution but blurs fast transients; a smaller window catches clicks and consonants but smears close pitches. 2048 is a useful balance for speech and music.",
          },
          {
            q: "Is the audio uploaded?",
            a: "No. Web Audio decodes the samples in this tab and the FFT and PNG are produced locally. Nothing is sent to a server.",
          },
        ],
      },
    },
  ],
})
