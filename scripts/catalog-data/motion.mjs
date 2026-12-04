import { checkboxField, colorField, numberField, options, selectField } from "./_helpers.mjs"

const qualityField = (defaultValue = "medium") =>
  selectField(
    "quality",
    "Quality",
    defaultValue,
    options(["high", "High"], ["medium", "Medium"], ["low", "Low"]),
    { hint: "Higher quality records a larger file." },
  )

const frameRateField = (defaultValue = 30) =>
  numberField("fps", "Frame rate", defaultValue, {
    min: 1,
    max: 60,
    step: 1,
    unit: "fps",
    hint: "Higher frame rates keep motion smoother and make larger files.",
  })

export default {
  "video-trim": {
    sample: "video",
    fields: [
      numberField("start", "Start", 0, { min: 0, step: 0.1, unit: "s" }),
      numberField("end", "End", 0, {
        min: 0,
        step: 0.1,
        unit: "s",
        hint: "Use 0 to keep everything after the start.",
      }),
      qualityField(),
      frameRateField(),
    ],
    exampleInput: { start: "0.2", end: "1.6", quality: "medium", fps: "30" },
    featured: true,
  },
  "video-converter": {
    sample: "video",
    fields: [
      selectField("format", "Output format", "webm", options(["webm", "WebM"], ["mp4", "MP4"]), {
        hint: "MP4 recording depends on the browser. WebM is the safest local output.",
      }),
      qualityField(),
      frameRateField(),
    ],
    exampleInput: { format: "webm", quality: "medium", fps: "30" },
  },
  "extract-audio": {
    sample: "audio",
    fields: [
      numberField("start", "Start", 0, { min: 0, step: 0.1, unit: "s" }),
      numberField("end", "End", 0, {
        min: 0,
        step: 0.1,
        unit: "s",
        hint: "Use 0 to take the rest of the soundtrack.",
      }),
    ],
    exampleInput: { start: "0", end: "0" },
  },
  "audio-trimmer": {
    sample: "audio",
    fields: [
      numberField("start", "Start", 0, { min: 0, step: 0.1, unit: "s" }),
      numberField("end", "End", 0, {
        min: 0,
        step: 0.1,
        unit: "s",
        hint: "Use 0 to keep everything after the start.",
      }),
    ],
    exampleInput: { start: "0.2", end: "1.2" },
  },
  "audio-converter": {
    sample: "audio",
    fields: [
      selectField(
        "sampleRate",
        "Sample rate",
        "keep",
        options(
          ["keep", "Keep source"],
          ["22050", "22,050 Hz"],
          ["44100", "44,100 Hz"],
          ["48000", "48,000 Hz"],
        ),
        { hint: "Keep source uses the file's own rate when the browser can read it." },
      ),
    ],
    exampleInput: { sampleRate: "keep" },
  },
  "normalize-audio": {
    sample: "audio",
    fields: [
      numberField("targetPeak", "Target peak", -1, {
        min: -60,
        max: 0,
        step: 0.5,
        unit: "dB",
        hint: "-1 dB leaves a little headroom. 0 dB is the ceiling.",
      }),
    ],
    exampleInput: { targetPeak: "-1" },
  },
  "video-to-gif": {
    sample: "video",
    fields: [
      numberField("start", "Start", 0, { min: 0, step: 0.1, unit: "s" }),
      numberField("end", "End", 1.5, { min: 0.1, step: 0.1, unit: "s" }),
      numberField("fps", "Frames per second", 10, {
        min: 1,
        max: 30,
        step: 1,
        unit: "fps",
        hint: "GIF export is capped at 300 frames.",
      }),
      numberField("width", "Width", 320, {
        min: 32,
        max: 1280,
        step: 8,
        unit: "px",
        hint: "Smaller widths make much smaller GIFs.",
      }),
      checkboxField("loop", "Loop forever", true),
    ],
    exampleInput: { start: "0", end: "1.5", fps: "10", width: "320", loop: "true" },
  },
  "gif-frames": {
    sample: "video",
    fields: [
      numberField("maxFrames", "Maximum frames", 120, {
        min: 1,
        max: 600,
        step: 1,
        hint: "Long animations are capped so the ZIP stays manageable.",
      }),
      numberField("fps", "Video frame rate", 2, {
        min: 1,
        max: 15,
        step: 1,
        unit: "fps",
        hint: "Only used when the input is a video instead of a GIF.",
      }),
    ],
    exampleInput: { maxFrames: "120", fps: "2" },
  },
  "voice-recorder": {
    inputMode: "none",
    sample: undefined,
    fields: [
      numberField("duration", "Recording length", 5, {
        min: 1,
        max: 100,
        step: 1,
        unit: "s",
        hint: "Recording starts when you press Run. Allow microphone access first.",
      }),
      selectField(
        "quality",
        "Quality",
        "medium",
        options(["high", "High"], ["medium", "Medium"], ["low", "Low"]),
      ),
    ],
    exampleInput: { duration: "5", quality: "medium" },
  },
  "audio-waveform": {
    sample: "audio",
    fields: [
      numberField("width", "Width", 1200, { min: 200, max: 4000, step: 10, unit: "px" }),
      numberField("height", "Height", 320, { min: 80, max: 2000, step: 10, unit: "px" }),
      colorField("color", "Waveform color", "#211D17"),
      colorField("background", "Background", "#F4F0E8"),
      checkboxField("transparent", "Transparent background", true),
    ],
    exampleInput: {
      width: "1200",
      height: "320",
      color: "#211D17",
      background: "#F4F0E8",
      transparent: "true",
    },
  },
  "mute-video": {
    sample: "video",
    fields: [qualityField(), frameRateField()],
    exampleInput: { quality: "medium", fps: "30" },
  },
  "video-resize": {
    sample: "video",
    fields: [
      numberField("width", "Width", 320, { min: 16, max: 3840, step: 2, unit: "px" }),
      numberField("height", "Height", 180, { min: 16, max: 2160, step: 2, unit: "px" }),
      frameRateField(24),
      qualityField(),
    ],
    exampleInput: { width: "160", height: "90", fps: "24", quality: "medium" },
  },
}
