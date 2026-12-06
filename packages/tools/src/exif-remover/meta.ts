import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen EXIF Wipe page. It removes metadata chunks only; image
 * pixels and compression bytes are carried over untouched.
 */
export const meta = defineMeta({
  id: "exif-remover",
  kind: "job",
  icon: "shield",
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
  primaryAction: "Wipe metadata",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "exif-remover",
      name: "EXIF Remover",
      description: "Strip EXIF, GPS, comments and PNG text from a JPEG or PNG without re-encoding it.",
      category: "security",
      alsoIn: ["images"],
      keywords: [
        "remove exif",
        "strip metadata",
        "remove gps from photo",
        "wipe exif",
        "photo privacy",
      ],
      featured: true,
      copy: {
        example: "A phone photo with GPS → photo-clean.jpg with no location data",
        howTo: [
          "Drop one JPEG or PNG",
          "Wipe the metadata",
          "Download the clean copy; the pixels are unchanged",
        ],
        faq: [
          {
            q: "Is the image re-compressed?",
            a: "No. Only metadata segments and chunks are removed, so the remaining image data is byte-for-byte the same.",
          },
          {
            q: "Does it remove everything hidden in the file?",
            a: "It removes the metadata this page understands: JPEG APP1/APP2/COM and PNG text/eXIf chunks. It cannot detect data hidden inside pixel values.",
          },
        ],
      },
    },
  ],
})
