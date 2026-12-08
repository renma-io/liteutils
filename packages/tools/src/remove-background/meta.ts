import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TOLERANCE = 24
const DEFAULT_COLOR = "#00FF00"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Background Lift page. The flood mode keeps the old
 * `tolerance` id, default 24 and 0–100 range; the new presets reuse the same
 * job with a key colour for global and chroma removal.
 */
export const meta = defineMeta({
  id: "remove-background",
  kind: "job",
  icon: "eye-off",
  fields: {
    mode: F.choice(
      "Background type",
      "flood",
      [
        ["flood", "Corners"],
        ["global", "Exact colour"],
        ["chroma", "Green screen"],
      ],
      { control: "segmented" },
    ),
    color: F.color("Key colour", DEFAULT_COLOR, {
      visibleWhen: { field: "mode", is: ["global", "chroma"] },
      hint: "Pixels close to this colour become transparent.",
    }),
    tolerance: F.number("Tolerance", DEFAULT_TOLERANCE, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Raise it for gradients and shadows; lower it to keep fine edges.",
    }),
    trim: F.toggle("Trim transparent edges", false, {
      visibleWhen: { field: "mode", is: ["global", "chroma"] },
      hint: "Crops the PNG to the pixels that remain.",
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
  primaryAction: "Lift background",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "remove-background",
      name: "Remove Solid Background",
      description: "Make a plain, high-contrast background transparent and download a PNG.",
      category: "images",
      alsoIn: [],
      keywords: ["remove background", "transparent png", "background remover", "cut out product"],
      locked: { mode: "flood", trim: false },
      copy: {
        example: "product-on-white.jpg → product.png",
        howTo: [
          "Drop an image with a plain background",
          "Raise the tolerance if specks remain",
          "Lift the background, then download the transparent PNG",
        ],
        faq: [
          {
            q: "Does it work on busy backgrounds?",
            a: "It is tuned for plain backgrounds; a noisy scene usually keeps too many unmatched pixels.",
          },
          {
            q: "Why did nothing change?",
            a: "No corner pixels matched. Raise the tolerance or choose an image with a clearer background.",
          },
        ],
      },
    },
    {
      slug: "green-screen-remover",
      name: "Green Screen Remover",
      description:
        "Key out a green screen by colour, ignoring lighting changes, and download a transparent PNG.",
      category: "images",
      alsoIn: [],
      keywords: ["green screen remover", "chroma key", "remove green background", "keying"],
      defaults: { mode: "chroma", color: "#00FF00", tolerance: 30 },
      locked: { mode: "chroma" },
      copy: {
        example: "A presenter on a green screen → presenter.png with the screen removed",
        howTo: [
          "Drop a photo or frame with a green screen",
          "Set the key colour and raise the tolerance for uneven lighting",
          "Remove the screen, then download the transparent PNG",
        ],
        faq: [
          {
            q: "How is a green screen different from an exact-colour background?",
            a: "Green-screen keying compares chroma while mostly ignoring brightness, so a shadowed part of the screen still matches. Exact-colour mode compares the full RGB distance instead.",
          },
          {
            q: "Why are green edges left behind?",
            a: "Compression and hair create pixels between the subject and the screen. Raise the tolerance slightly, or use an image with cleaner edges.",
          },
        ],
      },
    },
    {
      slug: "remove-white-background",
      name: "Remove White Background",
      description:
        "Turn every near-white pixel transparent, including enclosed white areas, and download a PNG.",
      category: "images",
      alsoIn: [],
      keywords: [
        "remove white background",
        "make white transparent",
        "white to transparent",
        "logo background",
      ],
      defaults: { mode: "global", color: "#FFFFFF", tolerance: 12 },
      locked: { mode: "global" },
      copy: {
        example: "A logo on white → logo.png with a transparent background",
        howTo: [
          "Drop an image with a white background",
          "Adjust the key colour if the background is off-white",
          "Remove the white, then download the PNG",
        ],
        faq: [
          {
            q: "How is this different from the corner tool?",
            a: "Exact-colour mode removes matching pixels everywhere, including white gaps inside the subject. The corner tool only removes a connected region reached from the edges.",
          },
          {
            q: "Will white eyes or highlights disappear?",
            a: "They can, because every matching pixel is removed. Use a tighter tolerance or the corner tool when the subject contains large areas of the key colour.",
          },
        ],
      },
    },
    {
      slug: "signature-extractor",
      name: "Signature Extractor",
      description:
        "Lift an ink signature off white paper, trim the empty margins and download a transparent PNG.",
      category: "images",
      alsoIn: ["business"],
      keywords: [
        "signature extractor",
        "transparent signature",
        "remove paper background",
        "signature png",
      ],
      defaults: { mode: "global", color: "#FFFFFF", tolerance: 18, trim: true },
      locked: { mode: "global" },
      copy: {
        example: "A scan of a signature on paper → a tight transparent signature.png",
        howTo: [
          "Drop a scan or photo of the signature",
          "Keep white as the key colour and raise the tolerance for grey paper",
          "Extract the ink, then download the trimmed transparent PNG",
        ],
        faq: [
          {
            q: "Why does it crop the result?",
            a: "Trim transparent edges is on by default, so the PNG contains the ink and little empty paper. Turn it off to keep the original canvas size.",
          },
          {
            q: "Does it clean up a shadow on the paper?",
            a: "Partially. A grey or uneven paper tone needs a higher tolerance, which may also fade lighter parts of the ink. A clean scan gives the best result.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: "flood",
    color: DEFAULT_COLOR,
    tolerance: Math.round(clamp(numberOption(options["tolerance"], DEFAULT_TOLERANCE), 0, 100)),
    trim: false,
  }),
})
