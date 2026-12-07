import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_RATES = [
  ["8000", "8 kHz"],
  ["16000", "16 kHz"],
  ["22050", "22.05 kHz"],
  ["32000", "32 kHz"],
  ["44100", "44.1 kHz"],
  ["48000", "48 kHz"],
] as const

const WAVEFORMS = [
  ["sine", "Sine"],
  ["square", "Square"],
  ["triangle", "Triangle"],
  ["sawtooth", "Sawtooth"],
] as const

const SWEEP_SHAPES = [
  ["linear", "Linear"],
  ["exponential", "Exponential"],
] as const

const NOISE_COLORS = [
  ["white", "White"],
  ["pink", "Pink"],
  ["brown", "Brown"],
] as const

/**
 * One synchronous WAV synthesizer serves the six inventory generators. Every
 * preset locks `mode`, so a page exposes only its own controls. All six are a
 * worker job with no file input: the samples are generated locally, written as
 * 16-bit PCM and returned as one WAV.
 */
export const meta = defineMeta({
  id: "tone-generator",
  kind: "job",
  icon: "waveform",
  fields: {
    mode: F.choice("Generator", "tone", [
      ["tone", "Tone"],
      ["binaural", "Binaural beat"],
      ["dtmf", "DTMF dial tones"],
      ["sweep", "Frequency sweep"],
      ["metronome", "Metronome"],
      ["noise", "Noise"],
    ]),
    sampleRate: F.choice("Sample rate", "44100", SAMPLE_RATES, {
      hint: "The WAV sample rate. Higher rates preserve higher frequencies and make larger files.",
    }),
    duration: F.number("Duration", 2, {
      min: 0.05,
      max: 120,
      step: 0.05,
      unit: "s",
      visibleWhen: { field: "mode", is: ["tone", "binaural", "sweep", "noise"] },
      hint: "Up to 120 seconds. The frame budget is 5,760,000 frames per channel.",
    }),
    volume: F.number("Volume", 80, {
      min: 1,
      max: 100,
      step: 5,
      unit: "%",
      control: "slider",
      hint: "Peak level before the 16-bit WAV encoding.",
    }),
    frequency: F.number("Frequency", 440, {
      min: 20,
      max: 20_000,
      step: 1,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["tone"] },
      hint: "Concert A is 440 Hz. 20 Hz–20 kHz is the audible range.",
    }),
    waveform: F.choice("Waveform", "sine", WAVEFORMS, {
      visibleWhen: { field: "mode", is: ["tone"] },
      hint: "Sine is the purest tone. Square, triangle and sawtooth add harmonics.",
    }),
    carrier: F.number("Carrier", 200, {
      min: 20,
      max: 5_000,
      step: 1,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["binaural"] },
      hint: "The steady tone heard in the left ear.",
    }),
    beat: F.number("Beat difference", 10, {
      min: 0.5,
      max: 40,
      step: 0.5,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["binaural"] },
      hint: "The right ear plays carrier + difference. Use headphones to hear the beat.",
    }),
    digits: F.text("Digits", "5551234", {
      mono: true,
      placeholder: "5551234 or 1*#",
      maxLength: 64,
      visibleWhen: { field: "mode", is: ["dtmf"] },
      hint: "Digits 0–9, *, # and A–D. Spaces, hyphens and parentheses are ignored.",
    }),
    dtmfTone: F.number("Tone length", 120, {
      min: 20,
      max: 1_000,
      step: 10,
      unit: "ms",
      visibleWhen: { field: "mode", is: ["dtmf"] },
      hint: "How long each DTMF pair sounds.",
    }),
    dtmfGap: F.number("Gap length", 60, {
      min: 0,
      max: 1_000,
      step: 10,
      unit: "ms",
      visibleWhen: { field: "mode", is: ["dtmf"] },
      hint: "Silence between tones. There is no trailing gap after the last digit.",
    }),
    sweepStart: F.number("Start frequency", 100, {
      min: 20,
      max: 20_000,
      step: 1,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["sweep"] },
    }),
    sweepEnd: F.number("End frequency", 10_000, {
      min: 20,
      max: 20_000,
      step: 1,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["sweep"] },
    }),
    sweepShape: F.choice("Sweep shape", "linear", SWEEP_SHAPES, {
      visibleWhen: { field: "mode", is: ["sweep"] },
      hint: "Exponential spends equal time in each octave; linear moves at a constant Hz per second.",
    }),
    bpm: F.number("Tempo", 120, {
      min: 30,
      max: 300,
      step: 1,
      unit: "BPM",
      visibleWhen: { field: "mode", is: ["metronome"] },
    }),
    beatsPerBar: F.number("Beats per bar", 4, {
      min: 1,
      max: 16,
      step: 1,
      visibleWhen: { field: "mode", is: ["metronome"] },
      hint: "The first beat of every bar is accented.",
    }),
    bars: F.number("Bars", 4, {
      min: 1,
      max: 64,
      step: 1,
      visibleWhen: { field: "mode", is: ["metronome"] },
      hint: "The total click track is bars × beats per bar × 60 / tempo seconds.",
    }),
    clickFrequency: F.number("Click pitch", 1_000, {
      min: 200,
      max: 4_000,
      step: 10,
      unit: "Hz",
      visibleWhen: { field: "mode", is: ["metronome"] },
      hint: "The accented first beat plays 1.5× this pitch.",
    }),
    noiseColor: F.choice("Noise colour", "white", NOISE_COLORS, {
      visibleWhen: { field: "mode", is: ["noise"] },
      hint: "White is flat, pink falls 3 dB per octave and brown falls 6 dB per octave.",
    }),
    seed: F.number("Seed", 1, {
      min: 1,
      max: 2_147_483_647,
      step: 1,
      visibleWhen: { field: "mode", is: ["noise"] },
      hint: "The same seed and settings reproduce exactly the same stereo waveform.",
    }),
  },
  accepts: {
    tokens: [],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 0,
    max: 0,
  },
  primaryAction: "Generate audio",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "binaural-beats",
      name: "Binaural Beats",
      description:
        "Create a stereo binaural beat from a steady carrier and a small frequency difference between the ears.",
      category: "media",
      alsoIn: [],
      keywords: ["binaural beats", "binaural tone", "stereo beat", "carrier frequency", "focus tone"],
      defaults: {
        mode: "binaural",
        carrier: 200,
        beat: 10,
        duration: 10,
        sampleRate: "44100",
        volume: 70,
      },
      locked: { mode: "binaural" },
      copy: {
        example: "200 Hz left + 210 Hz right for 10 seconds → a 10 Hz binaural beat",
        howTo: [
          "Choose a carrier and a beat difference up to 40 Hz",
          "Set the duration and sample rate",
          "Wear headphones, generate the WAV and listen",
        ],
        faq: [
          {
            q: "Do I need headphones?",
            a: "Yes. A binaural beat depends on each ear hearing one frequency. Speakers mix the two channels before they reach your ears, so the difference tone is no longer a true binaural beat.",
          },
          {
            q: "Which beat frequency should I use?",
            a: "The beat is simply the difference between the two carriers. This tool makes no health or sleep claims; choose a difference that is comfortable and keep the volume low.",
          },
          {
            q: "Why are both channels generated separately?",
            a: "The left channel is the carrier and the right channel is carrier + difference. Each channel is synthesized at full length, so the two tones stay aligned for the whole file.",
          },
        ],
      },
    },
    {
      slug: "dtmf-generator",
      name: "DTMF Tone Generator",
      description:
        "Generate standard DTMF dial tones for digits, star, hash and A–D with adjustable tone and gap lengths.",
      category: "media",
      alsoIn: [],
      keywords: ["dtmf generator", "touch tone", "dial tone", "phone tones", "dtmf frequencies"],
      defaults: {
        mode: "dtmf",
        digits: "5551234",
        dtmfTone: 120,
        dtmfGap: 60,
        sampleRate: "8000",
        volume: 80,
      },
      locked: { mode: "dtmf" },
      copy: {
        example: "5551234 at 120 ms tone + 60 ms gap → dtmf-5551234.wav",
        howTo: [
          "Type the digits, star, hash or A–D keys to dial",
          "Set the tone and gap lengths in milliseconds",
          "Generate the mono WAV and play it back",
        ],
        faq: [
          {
            q: "Which frequencies are used?",
            a: "Every key is a pair from the standard DTMF matrix: rows 697, 770, 852 and 941 Hz; columns 1209, 1336, 1477 and 1633 Hz. For example, 1 is 697 + 1209 Hz and # is 941 + 1477 Hz.",
          },
          {
            q: "Are the tones stereo?",
            a: "No. DTMF is a mono telephone signal, so both frequencies are mixed into one channel. The WAV keeps that mono layout.",
          },
          {
            q: "What happens to spaces and hyphens?",
            a: "Spaces, hyphens, dots, parentheses, slashes and a leading plus are ignored, so a copied phone number can be pasted directly. Any other character returns a notice listing what is not a DTMF key.",
          },
        ],
      },
    },
    {
      slug: "frequency-sweep",
      name: "Frequency Sweep",
      description:
        "Sweep a sine wave from one frequency to another, linearly or exponentially, for speaker and room tests.",
      category: "media",
      alsoIn: [],
      keywords: ["frequency sweep", "sine sweep", "chirp generator", "speaker test", "room test"],
      defaults: {
        mode: "sweep",
        sweepStart: 100,
        sweepEnd: 10_000,
        sweepShape: "linear",
        duration: 5,
        sampleRate: "44100",
        volume: 70,
      },
      locked: { mode: "sweep" },
      copy: {
        example: "100 Hz → 10 kHz over 5 seconds → sweep-100hz-10000hz.wav",
        howTo: [
          "Set the start and end frequencies",
          "Choose a linear or exponential shape and a duration",
          "Generate the WAV and play it at a safe volume",
        ],
        faq: [
          {
            q: "Linear or exponential?",
            a: "Linear changes the frequency by the same number of hertz each second. Exponential changes it by the same ratio, so it spends equal time in each octave and sounds more even across the audible range.",
          },
          {
            q: "Can I sweep backwards?",
            a: "Yes. Set the end frequency below the start frequency. The phase math works in either direction and the filename records both endpoints.",
          },
          {
            q: "Why start at 20 Hz?",
            a: "20 Hz is the usual lower limit of hearing. Very low sweeps can move a speaker cone a long way, so begin at a quiet level and raise it only after the sweep sounds clean.",
          },
        ],
      },
    },
    {
      slug: "metronome",
      name: "Metronome",
      description:
        "Render a click track at a chosen tempo, beats per bar and bar count, with an accented first beat.",
      category: "utilities",
      alsoIn: [],
      keywords: ["metronome", "click track", "bpm click", "practice tempo", "drum metronome"],
      defaults: {
        mode: "metronome",
        bpm: 120,
        beatsPerBar: 4,
        bars: 4,
        clickFrequency: 1_000,
        sampleRate: "44100",
        volume: 70,
      },
      locked: { mode: "metronome" },
      copy: {
        example: "120 BPM, 4/4, 4 bars → an 8-second click track",
        howTo: [
          "Choose the tempo in beats per minute",
          "Set beats per bar and how many bars to render",
          "Generate the mono WAV and practise along",
        ],
        faq: [
          {
            q: "How long will the click track be?",
            a: "Duration is bars × beats per bar × 60 / tempo. At 120 BPM, 4/4 and 4 bars it is exactly 8 seconds. The shared 120-second cap rejects longer combinations.",
          },
          {
            q: "How is the first beat marked?",
            a: "The first beat of every bar is louder and plays at 1.5× the click pitch. The remaining beats use the unaccented pitch.",
          },
          {
            q: "Is the click a recorded sample?",
            a: "No. Each click is a short sine burst with a fast decay, synthesized in the worker. The WAV is deterministic and contains no external audio.",
          },
        ],
      },
    },
    {
      slug: "noise-generator",
      name: "White / Pink / Brown Noise",
      description:
        "Generate repeatable stereo white, pink or brown noise from a seed, with a fixed duration and sample rate.",
      category: "utilities",
      alsoIn: [],
      keywords: ["noise generator", "white noise", "pink noise", "brown noise", "sleep noise"],
      defaults: {
        mode: "noise",
        noiseColor: "white",
        seed: 1,
        duration: 5,
        sampleRate: "44100",
        volume: 60,
      },
      locked: { mode: "noise" },
      copy: {
        example: "white noise, seed 1, 5 seconds → noise-white-seed-1.wav",
        howTo: [
          "Choose white, pink or brown noise",
          "Pick a seed, duration and sample rate",
          "Generate the stereo WAV; the same seed reproduces the same samples",
        ],
        faq: [
          {
            q: "What is the difference between the colours?",
            a: "White noise has equal energy at every frequency. Pink noise falls about 3 dB per octave, and brown noise falls about 6 dB per octave, which sounds deeper and softer.",
          },
          {
            q: "Is the noise random every time?",
            a: "It is random-looking but deterministic. The seed drives a small local PRNG, so the same colour, seed and length produce byte-for-byte the same WAV. Change the seed for a different waveform.",
          },
          {
            q: "Why are the channels different?",
            a: "Each channel gets its own seeded random stream, so the result is genuinely stereo rather than a duplicated mono track. The two streams still come from the same seed and stay reproducible.",
          },
        ],
      },
    },
    {
      slug: "tone-generator",
      name: "Tone Generator",
      description:
        "Synthesize a sine, square, triangle or sawtooth tone at any audible frequency and download a WAV.",
      category: "utilities",
      alsoIn: [],
      keywords: ["tone generator", "sine wave", "test tone", "440 hz", "audio signal generator"],
      defaults: {
        mode: "tone",
        waveform: "sine",
        frequency: 440,
        duration: 2,
        sampleRate: "44100",
        volume: 80,
      },
      locked: { mode: "tone" },
      copy: {
        example: "440 Hz sine for 2 seconds → tone-440hz.wav",
        howTo: [
          "Choose a waveform and frequency",
          "Set the duration, sample rate and volume",
          "Generate the mono WAV and download it",
        ],
        faq: [
          {
            q: "Which waveform should I start with?",
            a: "Sine is the purest reference tone and the safest choice for level tests. Square, triangle and sawtooth add harmonics, which is useful for ear training and distortion checks.",
          },
          {
            q: "Why WAV instead of MP3?",
            a: "WAV is uncompressed 16-bit PCM and every browser can play it. The samples are synthesized and written in this tab, so no encoder, server or network request is involved.",
          },
          {
            q: "What are the limits?",
            a: "The duration is capped at 120 seconds, the sample rate at 48 kHz and the output at 5,760,000 frames per channel. That is 120 seconds at 48 kHz; a longer or higher-rate request returns a notice instead of a partial file.",
          },
        ],
      },
    },
  ],
})
