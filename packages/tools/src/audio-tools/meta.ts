import { F, defineMeta } from "@liteutils/toolkit"

/** The six operations share one decode-and-write pipeline; each preset locks one. */
const OPERATIONS = [
  ["pitch", "Shift pitch"],
  ["speed", "Change speed"],
  ["tempo", "Change tempo (keep pitch)"],
  ["silence", "Remove silence"],
  ["reverse", "Reverse"],
  ["channels", "Stereo ↔ mono"],
] as const

const CHANNEL_MODES = [
  ["mono", "Mono"],
  ["stereo", "Stereo"],
] as const

/**
 * One implementation serves the six inventory audio utilities. Every narrow
 * page locks only its inventory `op`; the controls for the other operations
 * stay hidden, so each page shows just the settings it can use.
 *
 * Pitch and tempo use a local overlap-add granular pass with 2,048-sample
 * grains and four-times overlap. That keeps the duration/pitch relationship
 * without a network call or a native dependency, but it is preview quality:
 * dense polyphonic material can smear, and the ranges are deliberately capped.
 */
export const meta = defineMeta({
  id: "audio-tools",
  kind: "job",
  icon: "waveform",
  fields: {
    op: F.choice("Operation", "pitch", OPERATIONS, {
      hint: "Pick the audio change; only the controls it uses stay visible.",
    }),
    semitones: F.number("Pitch shift", 7, {
      min: -12,
      max: 12,
      step: 1,
      unit: "st",
      control: "slider",
      visibleWhen: { field: "op", is: ["pitch"] },
      hint: "Positive values raise the pitch; ±12 is one octave and the quality cap.",
    }),
    speed: F.number("Speed", 150, {
      min: 25,
      max: 400,
      step: 5,
      unit: "%",
      visibleWhen: { field: "op", is: ["speed"] },
      hint: "Above 100% is faster and shorter. Pitch moves with the speed, as on a tape.",
    }),
    tempo: F.number("Tempo", 150, {
      min: 50,
      max: 200,
      step: 5,
      unit: "%",
      visibleWhen: { field: "op", is: ["tempo"] },
      hint: "Above 100% is faster. 50–200% is the clean overlap-add range.",
    }),
    threshold: F.number("Silence threshold", -45, {
      min: -60,
      max: -20,
      step: 1,
      unit: "dB",
      control: "slider",
      visibleWhen: { field: "op", is: ["silence"] },
      hint: "A frame quieter than this counts as silence on every channel.",
    }),
    minSilence: F.number("Minimum silence", 0.5, {
      min: 0.05,
      max: 5,
      step: 0.05,
      unit: "s",
      visibleWhen: { field: "op", is: ["silence"] },
      hint: "Shorter quiet gaps are kept, so natural pauses and breaths survive.",
    }),
    channelMode: F.choice("Output channels", "mono", CHANNEL_MODES, {
      visibleWhen: { field: "op", is: ["channels"] },
      hint: "Mono averages all input channels; stereo duplicates a mono source.",
    }),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "audio",
  primaryAction: "Process audio",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "audio-pitch",
      name: "Pitch Shifter",
      description:
        "Raise or lower the pitch by up to an octave while the clip keeps its original length.",
      category: "media",
      keywords: ["pitch shifter", "change pitch", "semitones", "shift key", "audio pitch"],
      defaults: { semitones: 7 },
      locked: { op: "pitch" },
      copy: {
        example: "spoken-note.wav at +7 semitones → the same 2.0 s, a fifth higher",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Choose how many semitones to move, from −12 to +12",
          "Process, then download the WAV",
        ],
        faq: [
          {
            q: "How does the length stay the same?",
            a: "The pitch pass resamples short overlapping grains and adds them back at the original timeline, with 2,048-sample grains and four-times overlap. It is tuned for speech and music previews, not mastering, so dense chords and sharp cymbals can show some smearing. The range is capped at ±12 semitones and five minutes per run.",
          },
          {
            q: "Is the audio uploaded?",
            a: "No. The browser decodes the file, shifts the samples and writes the WAV in this tab.",
          },
        ],
      },
    },
    {
      slug: "audio-speed",
      name: "Change Audio Speed",
      description:
        "Play a clip faster or slower, with the pitch moving naturally along with the speed.",
      category: "media",
      keywords: ["change audio speed", "speed up audio", "slow down audio", "playback rate"],
      defaults: { speed: 150 },
      locked: { op: "speed" },
      copy: {
        example: "a 60 s voice note at 150% → about 40 s, with a higher voice",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Set the speed from 25% to 400%",
          "Process, then download the shorter or longer WAV",
        ],
        faq: [
          {
            q: "Does speed change the pitch too?",
            a: "Yes. Speed is linear resampling, so it behaves like a tape played faster: the clip gets shorter and the pitch rises. Use Change Tempo when the pitch must stay put.",
          },
          {
            q: "What are the limits?",
            a: "The speed range is 25–400% and the input is capped at five minutes. A slowed result is also capped at ten minutes, so trim a long source first.",
          },
        ],
      },
    },
    {
      slug: "audio-tempo",
      name: "Change Tempo (Keep Pitch)",
      description:
        "Speed a clip up or slow it down while voices and instruments keep their original pitch.",
      category: "media",
      keywords: ["change tempo", "time stretch", "keep pitch", "speed without pitch"],
      defaults: { tempo: 150 },
      locked: { op: "tempo" },
      copy: {
        example: "a 60 s loop at 80% → 75 s in the same key",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Set the tempo from 50% to 200%",
          "Process, then download the time-stretched WAV",
        ],
        faq: [
          {
            q: "Does the pitch really stay the same?",
            a: "Yes. Overlap-add grains are read at a different rate from the output timeline, so the key is preserved while the duration changes. The 50–200% range is the cleanest part of that method; very sharp drum hits can soften.",
          },
          {
            q: "When should I use speed instead?",
            a: "Use Change Audio Speed when the pitch should follow the playback rate. Use tempo when a voice or instrument must stay in its original key.",
          },
        ],
      },
    },
    {
      slug: "remove-silence",
      name: "Remove Silence",
      description:
        "Cut out silent waits longer than a chosen length, from anywhere in the recording.",
      category: "media",
      keywords: ["remove silence", "trim silence", "cut pauses", "silence remover"],
      defaults: { threshold: -45, minSilence: 0.5 },
      locked: { op: "silence" },
      copy: {
        example: "a 45 s take with two 2 s pauses → about 41 s of kept audio",
        howTo: [
          "Drop the recording whose pauses you want to tighten",
          "Set the silence threshold and the shortest gap to remove",
          "Process, then download the joined WAV",
        ],
        faq: [
          {
            q: "How is silence detected?",
            a: "Every sample frame is checked on every channel. A run quieter than the dB threshold is removed when it lasts at least the minimum length; shorter breaths and gaps are kept.",
          },
          {
            q: "Will quiet speech disappear?",
            a: "It can if the threshold sits above the speech. Lower the threshold toward −60 dB and shorten the minimum gap, then run again.",
          },
          {
            q: "Is the audio uploaded?",
            a: "No. Detection, cutting and WAV writing all run in this tab.",
          },
        ],
      },
    },
    {
      slug: "reverse-audio",
      name: "Reverse Audio",
      description:
        "Play the whole recording backwards, sample for sample, and keep the original length.",
      category: "media",
      keywords: ["reverse audio", "play backwards", "backwards audio", "reverse wav"],
      locked: { op: "reverse" },
      copy: {
        example: "a 12 s cymbal swell → the same swell played backwards",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Process the clip",
          "Download the reversed WAV and listen to the tail first",
        ],
        faq: [
          {
            q: "Are stereo channels reversed together?",
            a: "Yes. Each channel is reversed independently and the frames stay aligned, so the stereo image is not swapped.",
          },
          {
            q: "Why does the start sound like a fade?",
            a: "The original ending becomes the new beginning. If the source faded out, the reversed clip fades in; no extra effect is added.",
          },
        ],
      },
    },
    {
      slug: "stereo-to-mono",
      name: "Stereo ↔ Mono",
      description:
        "Fold a stereo track to mono, or duplicate a mono track to both stereo channels.",
      category: "media",
      keywords: ["stereo to mono", "mono to stereo", "downmix", "channel converter"],
      defaults: { channelMode: "mono" },
      locked: { op: "channels" },
      copy: {
        example: "a wide stereo mix → one centred mono file, or a mono mic → two equal channels",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Choose mono to fold channels together, or stereo to duplicate a mono source",
          "Process, then download the WAV",
        ],
        faq: [
          {
            q: "How is stereo folded to mono?",
            a: "All input channels are averaged equally. A sound that is out of phase between the left and right channels can partly cancel, which is normal for a mono sum.",
          },
          {
            q: "Does mono to stereo create a wider image?",
            a: "No. The same signal is copied to both channels, so the result is dual mono rather than true stereo width.",
          },
        ],
      },
    },
  ],
})
