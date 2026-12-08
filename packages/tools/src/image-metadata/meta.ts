import { defineMeta } from "@liteutils/toolkit"

/**
 * Reads image dimensions and metadata without re-encoding. Dimensions work for
 * every image the browser can decode; the EXIF/PNG-text receipt covers JPEG
 * and PNG, the two containers the shared scanner understands.
 */
export const meta = defineMeta({
  id: "image-metadata",
  kind: "job",
  icon: "eye",
  fields: {},
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "image",
  primaryAction: "Inspect",
  produces: { type: "text", format: "json" },
  presets: [
    {
      slug: "image-dimensions",
      name: "Image Dimensions",
      description:
        "Read an image's width, height, aspect ratio and megapixels without uploading the file.",
      category: "images",
      alsoIn: [],
      keywords: [
        "image dimensions",
        "image size in pixels",
        "aspect ratio",
        "check image resolution",
      ],
      copy: {
        example: "1920 × 1080 px → 2.07 MP · 16:9",
        howTo: [
          "Drop one image",
          "Inspect its dimensions",
          "Read the pixel size, aspect ratio and megapixel count",
        ],
        faq: [
          {
            q: "Does it change the image?",
            a: "No. The file is decoded only to measure it; nothing is rewritten, uploaded or saved.",
          },
          {
            q: "Why do the dimensions differ from the file name?",
            a: "The measurement comes from the pixels, not from text in the name. Cropping or exporting the image may have changed its real size.",
          },
        ],
      },
    },
    {
      slug: "image-metadata",
      name: "Image Metadata",
      description:
        "Inspect camera, date, orientation, GPS and PNG text metadata from a photo as JSON.",
      category: "images",
      alsoIn: ["security"],
      keywords: [
        "image metadata",
        "photo metadata viewer",
        "exif inspector",
        "gps in photo",
        "png text chunks",
      ],
      copy: {
        example: "A phone photo → camera model, capture date, orientation and GPS coordinates",
        howTo: [
          "Drop one JPEG or PNG",
          "Inspect the metadata receipt",
          "Use Remove Metadata before sharing a photo with GPS coordinates",
        ],
        faq: [
          {
            q: "Which image formats are read?",
            a: "JPEG EXIF, XMP and comments, plus PNG eXIf and text chunks. Other images still get their dimensions, with a warning that their metadata container is not parsed.",
          },
          {
            q: "Is the file modified?",
            a: "No. The receipt is generated from a read-only scan and the original file stays untouched.",
          },
        ],
      },
    },
  ],
})
