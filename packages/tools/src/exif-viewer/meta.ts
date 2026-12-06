import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen EXIF Inspector. The page reads JPEG APP1 and PNG
 * eXIf/text metadata without re-encoding, and prints the receipt as JSON.
 */
export const meta = defineMeta({
  id: "exif-viewer",
  kind: "job",
  icon: "eye",
  fields: {},
  accepts: {
    tokens: ["image"],
    mimes: ["image/jpeg", "image/png"],
    extensions: [".jpg", ".jpeg", ".png"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "image",
  primaryAction: "Inspect",
  produces: { type: "text", format: "json" },
  presets: [
    {
      slug: "exif-viewer",
      name: "EXIF Viewer",
      description: "Read camera, date, orientation, GPS and PNG text metadata from a JPEG or PNG.",
      category: "security",
      alsoIn: ["images"],
      keywords: [
        "exif viewer",
        "photo metadata",
        "gps exif",
        "camera metadata",
        "png text chunks",
      ],
      copy: {
        example: "A phone photo → camera model, capture date, orientation and GPS coordinates",
        howTo: [
          "Drop one JPEG or PNG",
          "Read the metadata receipt",
          "Use EXIF Remover before sharing a photo with GPS coordinates",
        ],
        faq: [
          {
            q: "Why is my photo missing EXIF?",
            a: "Screenshots and edited exports often carry no EXIF. The receipt lists what is actually in the file rather than guessing.",
          },
          {
            q: "Does viewing change the image?",
            a: "No. The file is only read; nothing is uploaded or rewritten.",
          },
        ],
      },
    },
  ],
})
