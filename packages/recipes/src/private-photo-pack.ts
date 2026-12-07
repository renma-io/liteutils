import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "private-photo-pack",
  name: "Private Photo Pack",
  description:
    "Strip EXIF metadata from a photo, then recompress it as a lighter WebP before sharing.",
  category: "images",
  keywords: ["remove photo metadata", "strip exif", "compress photo for sharing"],
  steps: [
    { tool: "exif-remover" },
    { tool: "image-compress", values: { format: "webp", quality: 80 } },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop a JPEG or PNG photo",
      "The chain removes its metadata and re-encodes it as WebP",
      "Download the cleaned photo",
    ],
    faq: [
      {
        q: "What metadata is removed?",
        a: "The EXIF pass drops camera, location and timestamp fields that the browser can read from the file.",
      },
      {
        q: "Is the image quality reduced?",
        a: "The re-encode uses quality 80, which is a good balance for sharing. Customize a copy to raise it.",
      },
    ],
  },
})
