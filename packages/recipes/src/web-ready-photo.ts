import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "web-ready-photo",
  name: "Web-Ready Photo",
  description: "Resize a photo, strip its camera metadata, then encode a lighter WebP for the web.",
  category: "images",
  keywords: [
    "web ready photo",
    "resize strip exif webp",
    "optimize photo for website",
    "remove metadata before upload",
  ],
  steps: [
    {
      tool: "image-resize",
      values: { mode: "pixels", width: 1600, height: 900, lockAspect: true },
    },
    { tool: "remove-metadata" },
    {
      tool: "image-compress",
      mode: "all",
      values: { format: "webp", quality: 80 },
    },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop the photo you want to publish",
      "The chain resizes the long edge to 1600 px and strips camera and GPS metadata",
      "The last step encodes a WebP at quality 80",
      "Download the cleaned, smaller photo",
    ],
    faq: [
      {
        q: "Why strip metadata before the WebP step?",
        a: "Resizing can carry the original EXIF block forward. Removing it explicitly means the cleaned file is private even if you stop the chain before the final encode.",
      },
      {
        q: "Will the photo lose quality?",
        a: "Resizing to 1600 px and encoding at quality 80 is a deliberate web balance. Customize a copy to raise the width or quality if you need a larger image.",
      },
      {
        q: "Can I run it over several photos?",
        a: "Yes. The resize and metadata steps accept several files, and the compress step runs once per image. Dropping a folder starts a background stack.",
      },
    ],
  },
})
