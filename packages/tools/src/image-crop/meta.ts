import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_RATIO = "1:1"
const DEFAULT_OFFSET = 50

export const CROP_RATIOS = [
  ["original", "Original ratio"],
  ["1:1", "Square"],
  ["4:3", "4:3"],
  ["3:2", "3:2"],
  ["16:9", "16:9"],
  ["9:16", "9:16"],
  ["4:5", "4:5"],
  ["3:4", "3:4"],
  ["2:3", "2:3"],
] as const
type Ratio = (typeof CROP_RATIOS)[number][0]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const ratioOption = (value: string | undefined): Ratio =>
  CROP_RATIOS.find(([ratio]) => ratio === value?.trim())?.[0] ?? DEFAULT_RATIO

/**
 * Replaces the frozen Snapshot Crop page as a workspace. The ratio choices,
 * offset ids, 0–100 range and default 50% stay the old form's, so a saved
 * recipe normalizes through `legacyOptions` without a migration.
 */
export const meta = defineMeta({
  id: "image-crop",
  kind: "workspace",
  icon: "crop",
  fields: {
    mode: F.choice(
      "Mode",
      "crop",
      [
        ["crop", "Crop"],
        ["edit", "Edit"],
      ],
      { control: "select" },
    ),
    ratio: F.choice("Aspect ratio", DEFAULT_RATIO, CROP_RATIOS, { control: "select" }),
    offsetX: F.number("Horizontal offset", DEFAULT_OFFSET, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "0% keeps the crop at the left edge; 100% at the right.",
    }),
    offsetY: F.number("Vertical offset", DEFAULT_OFFSET, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "0% keeps the crop at the top; 100% at the bottom.",
    }),
    rotate: F.number("Rotation", 0, {
      min: -180,
      max: 180,
      step: 1,
      unit: "°",
      visibleWhen: { field: "mode", is: ["edit"] },
      hint: "Positive turns clockwise; the canvas grows to fit the result.",
    }),
    brightness: F.number("Brightness", 0, {
      min: -100,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["edit"] },
    }),
    contrast: F.number("Contrast", 0, {
      min: -100,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["edit"] },
    }),
    saturation: F.number("Saturation", 0, {
      min: -100,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["edit"] },
      hint: "−100% is greyscale; +100% doubles the colour distance from grey.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-crop",
      name: "Image Cropper",
      description: "Crop to any aspect ratio, then export.",
      category: "images",
      keywords: ["crop image", "crop photo", "aspect ratio crop", "image cropper", "square crop"],
      defaults: { ratio: DEFAULT_RATIO, offsetX: DEFAULT_OFFSET, offsetY: DEFAULT_OFFSET },
      locked: { mode: "crop" },
      copy: {
        example: "16:9 crop from a 4:3 photo",
        howTo: [
          "Drop an image and choose an aspect ratio",
          "Slide the crop left or right, up or down to frame the subject",
          "Export, then download the cropped image",
        ],
        faq: [
          {
            q: "Does it change the original?",
            a: "No. The export is a new file.",
          },
          {
            q: "Why is part of the image cut off?",
            a: "A ratio crop keeps the largest box of that shape inside the photo. Move the offsets to choose which part survives.",
          },
        ],
      },
    },
    {
      slug: "photo-editor",
      name: "Photo Editor",
      description:
        "Crop, rotate and adjust brightness, contrast and saturation in one local photo editor.",
      category: "images",
      keywords: [
        "photo editor",
        "image editor",
        "rotate photo",
        "brightness contrast",
        "crop photo",
      ],
      defaults: {
        ratio: "original",
        offsetX: DEFAULT_OFFSET,
        offsetY: DEFAULT_OFFSET,
        rotate: 0,
        brightness: 0,
        contrast: 0,
        saturation: 0,
      },
      locked: { mode: "edit" },
      copy: {
        example: "straighten, brighten and warm a photo → an edited PNG",
        howTo: [
          "Drop a photo and keep the original ratio, or pick a crop shape",
          "Rotate, then adjust brightness, contrast and saturation",
          "Export, then download the edited image",
        ],
        faq: [
          {
            q: "Can I undo an adjustment?",
            a: "Yes. Each slider returns to zero, and Reset crop returns the ratio and offsets to their defaults without touching the file on your device.",
          },
          {
            q: "Does the editor keep the original?",
            a: "No. Every export is a new file; the staged photo is only read and never written back.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "edit" ? "edit" : "crop",
    ratio: ratioOption(options["ratio"]),
    offsetX: Math.round(clamp(numberOption(options["offsetX"], DEFAULT_OFFSET), 0, 100)),
    offsetY: Math.round(clamp(numberOption(options["offsetY"], DEFAULT_OFFSET), 0, 100)),
    rotate: clamp(numberOption(options["rotate"], 0), -180, 180),
    brightness: clamp(numberOption(options["brightness"], 0), -100, 100),
    contrast: clamp(numberOption(options["contrast"], 0), -100, 100),
    saturation: clamp(numberOption(options["saturation"], 0), -100, 100),
  }),
})
