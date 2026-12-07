import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_FORMAT = "webp"
const DEFAULT_QUALITY = 90
const FORMATS = ["webp", "jpeg", "png", "avif"] as const
type ImageFormat = (typeof FORMATS)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const formatOption = (value: string | undefined, fallback: ImageFormat): ImageFormat => {
  if (value === undefined) return fallback
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  return FORMATS.includes(normal as ImageFormat) ? (normal as ImageFormat) : fallback
}

/**
 * Replaces the frozen Snapshot Convert page. The format and quality ids,
 * defaults and ranges are the old form's, so saved recipes migrate through
 * `legacyOptions`.
 */
export const meta = defineMeta({
  id: "image-convert",
  kind: "job",
  icon: "shuffle",
  fields: {
    format: F.choice(
      "Format",
      DEFAULT_FORMAT,
      [
        ["webp", "WebP"],
        ["jpeg", "JPEG"],
        ["png", "PNG"],
        ["avif", "AVIF"],
      ],
      { control: "segmented" },
    ),
    quality: F.number("Quality", DEFAULT_QUALITY, {
      min: 1,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Applies to JPEG, WebP, and AVIF. PNG is always lossless.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Convert",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-convert",
      name: "Image Converter",
      description: "Convert one image to PNG, JPEG, WebP or AVIF and download the new file.",
      category: "images",
      keywords: ["convert image", "png to webp", "jpeg to png", "image format converter"],
      featured: true,
      copy: {
        example: "photo.png → photo.webp",
        howTo: [
          "Drop the image you want to convert",
          "Pick an output format and quality",
          "Convert, then download the new file",
        ],
        faq: [
          {
            q: "Which format should I choose?",
            a: "WebP and AVIF are small for photos; PNG suits flat graphics and transparency.",
          },
          {
            q: "Does converting change the dimensions?",
            a: "No. The pixel width and height stay the same; only the format and compression change.",
          },
        ],
      },
    },
    {
      slug: "avif-to-jpg",
      name: "AVIF to JPG",
      description:
        "Convert an AVIF photo to JPG, the format almost every app can open, with transparency flattened onto white.",
      category: "images",
      keywords: [
        "avif to jpg",
        "avif to jpeg",
        "convert avif",
        "avif converter",
        "image format converter",
      ],
      locked: { format: "jpeg" },
      copy: {
        example: "photo.avif → photo.jpg",
        howTo: [
          "Drop an AVIF image",
          "Leave quality at 90% or lower it for a smaller file",
          "Convert, then download the JPG",
        ],
        faq: [
          {
            q: "Why does my AVIF fail to open?",
            a: "AVIF decoding depends on the browser. A current Chrome, Edge, Firefox or Safari can open it; an older browser shows an error here instead of uploading the file somewhere else.",
          },
          {
            q: "What happens to transparency in a JPG?",
            a: "JPG has no alpha channel, so clear pixels are composited onto white rather than turning black.",
          },
          {
            q: "Can I convert several AVIF files at once?",
            a: "This page converts one image per run. Choose the next file after the first download to convert another.",
          },
        ],
      },
    },
    {
      slug: "avif-to-png",
      name: "AVIF to PNG",
      description:
        "Convert an AVIF photo to lossless PNG with the original dimensions and any transparency preserved.",
      category: "images",
      keywords: [
        "avif to png",
        "convert avif",
        "avif converter",
        "avif to png online",
        "lossless image converter",
      ],
      locked: { format: "png" },
      copy: {
        example: "photo.avif → photo.png",
        howTo: [
          "Drop an AVIF image",
          "Convert it without resizing so every pixel is kept",
          "Download the PNG",
        ],
        faq: [
          {
            q: "Why does my AVIF fail to open?",
            a: "AVIF decoding depends on the browser. A current Chrome, Edge, Firefox or Safari can open it; an older browser shows an error here instead of uploading the file somewhere else.",
          },
          {
            q: "Why is the PNG larger than the AVIF?",
            a: "AVIF compresses photos very tightly. PNG is lossless, so it usually becomes several times larger while keeping every decoded pixel.",
          },
          {
            q: "Can I convert more than one image?",
            a: "This page converts a single file per run. Convert the next AVIF by choosing it after the first download.",
          },
        ],
      },
    },
    {
      slug: "bmp-to-png",
      name: "BMP to PNG",
      description:
        "Turn an uncompressed BMP bitmap into a smaller, web-friendly PNG without changing its pixels.",
      category: "images",
      keywords: [
        "bmp to png",
        "bitmap converter",
        "convert bmp",
        "bmp image",
        "lossless image conversion",
      ],
      locked: { format: "png" },
      copy: {
        example: "scan.bmp → scan.png",
        howTo: [
          "Drop a BMP file",
          "Convert it to PNG with lossless compression",
          "Download the new PNG",
        ],
        faq: [
          {
            q: "Why is the PNG smaller than the BMP?",
            a: "BMP usually stores every pixel uncompressed. PNG applies lossless compression, so the image looks the same in a smaller file.",
          },
          {
            q: "Does BMP transparency survive?",
            a: "BMP rarely stores an alpha channel. If your bitmap does mark pixels transparent, those pixels stay transparent in the PNG.",
          },
          {
            q: "Can I convert a folder of BMP files?",
            a: "This page handles one image per run. The batch image tools can process several files together when you need that.",
          },
        ],
      },
    },
    {
      slug: "gif-to-png",
      name: "GIF to PNG",
      description:
        "Convert the first frame of a GIF into a still PNG with its colours and transparency intact.",
      category: "images",
      keywords: [
        "gif to png",
        "convert gif",
        "gif frame",
        "gif to image",
        "animated gif converter",
      ],
      locked: { format: "png" },
      copy: {
        example: "reaction.gif → reaction.png",
        howTo: ["Drop a GIF", "The first frame becomes one still PNG", "Download the image"],
        faq: [
          {
            q: "Does the animation survive?",
            a: "No. A PNG is a still image, so this page converts the first GIF frame only. Use GIF Frames when you need every frame.",
          },
          {
            q: "Will transparency be preserved?",
            a: "Yes. A transparent GIF background stays transparent in the PNG.",
          },
          {
            q: "Which frame is used?",
            a: "This page converts one GIF per run and always uses the first frame in the file. If you need a later frame, extract the frames first and convert the one you want.",
          },
        ],
      },
    },
    {
      slug: "jpg-to-png",
      name: "JPG to PNG",
      description:
        "Convert a JPG photo to lossless PNG for editing, without adding another round of quality loss.",
      category: "images",
      keywords: [
        "jpg to png",
        "jpeg to png",
        "convert jpg",
        "jpg converter",
        "lossless image conversion",
      ],
      locked: { format: "png" },
      copy: {
        example: "photo.jpg → photo.png",
        howTo: ["Drop a JPG or JPEG", "Convert it to PNG without resizing", "Download the PNG"],
        faq: [
          {
            q: "Does converting restore lost detail?",
            a: "No. JPG compression is already baked into the pixels. PNG preserves what remains but cannot bring back discarded detail.",
          },
          {
            q: "Why did the file get bigger?",
            a: "PNG stores every pixel losslessly, so a photo that JPG compressed heavily usually becomes a larger file.",
          },
          {
            q: "Can I convert several JPG files at once?",
            a: "This page converts one image per run. Choose the next file after downloading the first PNG to convert another.",
          },
        ],
      },
    },
    {
      slug: "jpg-to-webp",
      name: "JPG to WebP",
      description: "Convert a JPG photo to WebP for a smaller file at the quality you choose.",
      category: "images",
      keywords: ["jpg to webp", "jpeg to webp", "convert jpg", "webp converter", "compress image"],
      locked: { format: "webp" },
      copy: {
        example: "photo.jpg → photo.webp",
        howTo: [
          "Drop a JPG or JPEG",
          "Set the quality slider; 90% keeps good detail",
          "Convert, then download the WebP",
        ],
        faq: [
          {
            q: "Is WebP smaller than JPG?",
            a: "For most photos, yes. WebP usually saves 20–35% at similar visual quality, though the exact result depends on the image.",
          },
          {
            q: "Can every app open WebP?",
            a: "Current browsers and most design tools can. If an older app cannot, choose JPG instead.",
          },
          {
            q: "Can I convert more than one JPG?",
            a: "This page converts one image per run. Convert the next photo by choosing it after the first download.",
          },
        ],
      },
    },
    {
      slug: "png-to-jpg",
      name: "PNG to JPG",
      description:
        "Convert a PNG to JPG and flatten transparent pixels onto a clean white background.",
      category: "images",
      keywords: [
        "png to jpg",
        "png to jpeg",
        "convert png",
        "jpg converter",
        "flatten transparency",
      ],
      locked: { format: "jpeg" },
      copy: {
        example: "logo.png → logo.jpg",
        howTo: [
          "Drop a PNG image",
          "Pick the JPG quality; 90% is a good start",
          "Convert, then download the JPG",
        ],
        faq: [
          {
            q: "What happens to transparent areas?",
            a: "JPG has no transparency, so every clear pixel is composited onto white. If you need to keep the cut-out, use PNG or WebP instead.",
          },
          {
            q: "Does JPG reduce quality?",
            a: "Yes, slightly. The quality slider trades file size for detail, and 90% is visually close to the original for most photos.",
          },
          {
            q: "Can I convert several PNG files at once?",
            a: "This page converts one image per run. Choose the next file after downloading the first JPG to convert another.",
          },
        ],
      },
    },
    {
      slug: "png-to-webp",
      name: "PNG to WebP",
      description: "Convert a PNG to WebP, keeping transparency while making the file smaller.",
      category: "images",
      keywords: [
        "png to webp",
        "convert png",
        "webp converter",
        "compress png",
        "transparent image",
      ],
      locked: { format: "webp" },
      copy: {
        example: "screenshot.png → screenshot.webp",
        howTo: ["Drop a PNG image", "Choose the WebP quality", "Convert, then download the WebP"],
        faq: [
          {
            q: "Does WebP keep transparency?",
            a: "Yes. Unlike JPG, WebP supports an alpha channel, so clear pixels stay clear.",
          },
          {
            q: "Is WebP good for screenshots?",
            a: "It handles flat graphics and text well, and quality 100% keeps the most detail. Lower values make the file smaller.",
          },
          {
            q: "Can I convert more than one PNG?",
            a: "This page converts a single image per run. Convert the next PNG by choosing it after the first download.",
          },
        ],
      },
    },
    {
      slug: "webp-to-jpg",
      name: "WebP to JPG",
      description:
        "Convert a WebP image to JPG for older editors, printers and upload forms that need it.",
      category: "images",
      keywords: ["webp to jpg", "webp to jpeg", "convert webp", "webp converter", "jpg export"],
      locked: { format: "jpeg" },
      copy: {
        example: "photo.webp → photo.jpg",
        howTo: ["Drop a WebP image", "Set the JPG quality", "Convert, then download the JPG"],
        faq: [
          {
            q: "Why convert WebP to JPG?",
            a: "Older editors, printers and upload forms may reject WebP. JPG is accepted almost everywhere.",
          },
          {
            q: "What happens to WebP transparency?",
            a: "JPG cannot store alpha, so transparent areas are filled with white.",
          },
          {
            q: "Can I convert several WebP files at once?",
            a: "This page converts one image per run. Choose the next file after downloading the first JPG to convert another.",
          },
        ],
      },
    },
    {
      slug: "webp-to-png",
      name: "WebP to PNG",
      description:
        "Convert a WebP image to lossless PNG with transparency and every decoded pixel kept.",
      category: "images",
      keywords: [
        "webp to png",
        "convert webp",
        "webp converter",
        "lossless image conversion",
        "transparent image",
      ],
      locked: { format: "png" },
      copy: {
        example: "graphic.webp → graphic.png",
        howTo: ["Drop a WebP image", "Convert it to PNG without resizing", "Download the PNG"],
        faq: [
          {
            q: "Does PNG preserve WebP transparency?",
            a: "Yes. Both formats support an alpha channel, so clear pixels stay clear.",
          },
          {
            q: "Why is the PNG larger?",
            a: "PNG uses lossless compression, while WebP can discard detail to save space. The PNG keeps every decoded pixel and is often bigger.",
          },
          {
            q: "Can I convert more than one WebP?",
            a: "This page converts a single image per run. Convert the next file by choosing it after the first download.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format:
      options["format"] === undefined ? DEFAULT_FORMAT : formatOption(options["format"], "png"),
    quality: clamp(numberOption(options["quality"], DEFAULT_QUALITY), 1, 100),
  }),
})
