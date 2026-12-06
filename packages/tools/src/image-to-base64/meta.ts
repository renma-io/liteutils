import { defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen Image to Base64 page. It stays a standalone job rather
 * than a mode of the compute Base64 tool: the input must be an image file and
 * the primary output is a ready-to-paste data URI.
 */
export const meta = defineMeta({
  id: "image-to-base64",
  kind: "job",
  icon: "code",
  fields: {},
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Encode",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "image-to-base64",
      name: "Image to Base64",
      description: "Encode an image as a Base64 data URI plus a plain text copy.",
      category: "images",
      alsoIn: ["developer"],
      keywords: ["image to base64", "base64 image", "data uri", "encode image"],
      copy: {
        example: "logo.png → data:image/png;base64,iVBORw0KGgo…",
        howTo: [
          "Drop the image you want to encode",
          "Encode it to a Base64 data URI",
          "Copy the URI or download the text file",
        ],
        faq: [
          {
            q: "Does this resize or re-encode the image?",
            a: "No. The original file bytes are encoded exactly as they are.",
          },
          {
            q: "When should I use a separate image URL instead?",
            a: "Data URIs are convenient for small icons and emails; large photos are better served as files.",
          },
        ],
      },
    },
  ],
})
