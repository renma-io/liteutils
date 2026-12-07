import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "web-ready-images",
  name: "Make Images Web-Ready",
  description: "Resize photos to a sensible width and convert them to WebP for a faster page load.",
  category: "images",
  keywords: ["optimize images for web", "resize and convert webp", "batch webp images"],
  steps: [
    {
      tool: "image-resize",
      mode: "all",
      values: { mode: "pixels", width: 1600, height: 900, lockAspect: true },
      ask: ["width"],
    },
    { tool: "image-convert", values: { format: "webp", quality: 82 } },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop one photo or a folder",
      "Pick the long-edge width",
      "Run, then download the WebP files",
    ],
    faq: [
      {
        q: "Will it keep the folder layout?",
        a: "Yes. Folder picks keep relative paths when the results are delivered as a ZIP.",
      },
      {
        q: "Does it work for transparent PNGs?",
        a: "WebP keeps transparency, so logos and cut-outs stay clean through the resize and conversion.",
      },
    ],
  },
})
