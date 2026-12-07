import { F, defineMeta } from "@liteutils/toolkit"

const QUALITY_OPTIONS = [
  ["high", "High"],
  ["medium", "Medium"],
  ["low", "Low"],
] as const
const ROTATION_OPTIONS = [
  ["90", "90° clockwise"],
  ["180", "180°"],
  ["270", "90° counter-clockwise"],
] as const
const FLIP_OPTIONS = [
  ["none", "No flip"],
  ["horizontal", "Horizontal"],
  ["vertical", "Vertical"],
] as const

export const meta = defineMeta({
  id: "video-editor",
  kind: "job",
  icon: "film",
  fields: {
    mode: F.choice(
      "Edit",
      "compress",
      [
        ["compress", "Compress"],
        ["crop", "Crop"],
        ["rotate", "Rotate / flip"],
        ["speed", "Change speed"],
      ],
      { control: "select" },
    ),
    quality: F.choice("Quality", "medium", QUALITY_OPTIONS, {
      visibleWhen: { field: "mode", is: ["compress"] },
      hint: "Lower quality records a smaller file.",
    }),
    scale: F.number("Scale", 75, {
      min: 25,
      max: 100,
      step: 5,
      unit: "%",
      visibleWhen: { field: "mode", is: ["compress"] },
      hint: "Scales the frame before encoding; 100% keeps the source size.",
    }),
    cropX: F.number("Crop X", 80, {
      min: 0,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    cropY: F.number("Crop Y", 45, {
      min: 0,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    cropWidth: F.number("Crop width", 160, {
      min: 0,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["crop"] },
      hint: "0 uses the remaining width from Crop X.",
    }),
    cropHeight: F.number("Crop height", 90, {
      min: 0,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["crop"] },
      hint: "0 uses the remaining height from Crop Y.",
    }),
    rotation: F.choice("Rotation", "90", ROTATION_OPTIONS, {
      visibleWhen: { field: "mode", is: ["rotate"] },
    }),
    flip: F.choice("Flip", "none", FLIP_OPTIONS, {
      visibleWhen: { field: "mode", is: ["rotate"] },
    }),
    speed: F.number("Playback speed", 2, {
      min: 0.25,
      max: 4,
      step: 0.25,
      unit: "×",
      visibleWhen: { field: "mode", is: ["speed"] },
      hint: "2× plays and records twice as fast; the output is half as long.",
    }),
    fps: F.number("Frame rate", 30, {
      min: 1,
      max: 60,
      step: 1,
      unit: "fps",
      advanced: true,
    }),
  },
  accepts: {
    tokens: ["video"],
    mimes: ["video/*"],
    extensions: [".mp4", ".webm", ".mov", ".m4v"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  primaryAction: "Edit",
  produces: { type: "files", tokens: ["video"], arity: "one" },
  presets: [
    {
      slug: "video-compress",
      name: "Compress Video",
      description:
        "Shrink a clip by scaling the frame and re-encoding it at a lower quality in this tab.",
      category: "media",
      alsoIn: [],
      keywords: ["compress video", "reduce video size", "shrink video", "smaller video"],
      defaults: { mode: "compress", quality: "medium", scale: 75, fps: 30 },
      locked: { mode: "compress" },
      copy: {
        example: "sample.webm at 75% and medium quality → a smaller WebM",
        howTo: [
          "Drop the clip you want to shrink",
          "Choose a scale and a quality",
          "Run, then download the smaller file",
        ],
        faq: [
          {
            q: "How much smaller will the file be?",
            a: "It depends on the clip: scaling by 75% removes about 44% of the pixels, and the lower bitrate removes more. Check the before and after sizes in the result.",
          },
          {
            q: "Does compressing keep the audio?",
            a: "Yes. The browser recorder keeps the audio track and re-encodes it at a lower bitrate; keep the original if you need a pristine copy.",
          },
        ],
      },
    },
    {
      slug: "video-crop",
      name: "Crop Video",
      description:
        "Trim a video to a numeric pixel box by entering the X, Y, width and height of the area you want to keep.",
      category: "media",
      alsoIn: [],
      keywords: ["crop video", "video crop", "trim frame", "cut video edges"],
      defaults: { mode: "crop", cropX: 80, cropY: 45, cropWidth: 160, cropHeight: 90, fps: 30 },
      locked: { mode: "crop" },
      copy: {
        example: "320 × 180 clip → the 160 × 90 box at (80, 45)",
        howTo: [
          "Drop a clip and note the frame size in the result",
          "Enter the crop X and Y, then the width and height",
          "Crop, then download the new video",
        ],
        faq: [
          {
            q: "What do X and Y measure?",
            a: "Pixels from the top-left corner of the source frame. The crop width and height are the kept region; a width or height of 0 keeps everything to the edge.",
          },
          {
            q: "What if the box is outside the frame?",
            a: "The box is clamped to the source frame and always keeps at least 2 × 2 pixels, so a wrong number cannot produce an empty video.",
          },
        ],
      },
    },
    {
      slug: "video-rotate",
      name: "Rotate / Flip Video",
      description:
        "Rotate a clip by 90, 180 or 270 degrees, or mirror it horizontally or vertically before download.",
      category: "media",
      alsoIn: [],
      keywords: ["rotate video", "flip video", "mirror video", "turn video"],
      defaults: { mode: "rotate", rotation: "90", flip: "none", fps: 30 },
      locked: { mode: "rotate" },
      copy: {
        example: "a portrait clip at 90° → landscape frames",
        howTo: [
          "Drop the clip",
          "Choose a rotation and an optional flip",
          "Rotate, then download the re-encoded video",
        ],
        faq: [
          {
            q: "Does rotation keep the frame upright?",
            a: "Yes. A 90° or 270° rotation swaps the output width and height so the picture is not stretched, and the recorder writes the new orientation.",
          },
          {
            q: "Can I rotate and flip at the same time?",
            a: "Yes. Pick both controls; the flip is applied after the rotation in the same canvas transform.",
          },
        ],
      },
    },
    {
      slug: "video-speed",
      name: "Change Video Speed",
      description:
        "Speed a clip up or slow it down from 0.25× to 4×, with the soundtrack re-recorded at the new rate.",
      category: "media",
      alsoIn: [],
      keywords: ["video speed", "speed up video", "slow motion video", "playback rate"],
      defaults: { mode: "speed", speed: 2, fps: 30 },
      locked: { mode: "speed" },
      copy: {
        example: "2× on a two-second clip → a one-second clip",
        howTo: [
          "Drop the clip you want to retime",
          "Set a playback speed between 0.25× and 4×",
          "Run, then download the retimed video",
        ],
        faq: [
          {
            q: "Does the audio change pitch?",
            a: "The browser plays the element at the chosen rate, so the soundtrack is re-recorded at that rate and its pitch follows the playback.",
          },
          {
            q: "Why does a slow clip take longer to encode?",
            a: "The recorder runs in real time. A 0.5× clip plays for twice its source length, so the recording takes about that long.",
          },
        ],
      },
    },
  ],
})
