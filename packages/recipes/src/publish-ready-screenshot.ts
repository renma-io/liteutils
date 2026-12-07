import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "publish-ready-screenshot",
  name: "Publish-Ready Screenshot",
  description: "Resize a screenshot, convert it to WebP and squeeze it down for a lighter upload.",
  category: "images",
  keywords: ["optimize screenshot", "screenshot to webp", "compress screenshot"],
  steps: [
    {
      tool: "image-resize",
      values: { mode: "pixels", width: 1600, height: 900, lockAspect: true },
    },
    { tool: "image-convert", values: { format: "webp", quality: 88 } },
    { tool: "image-compress", values: { format: "webp", quality: 76 } },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop a screenshot",
      "Choose the long-edge width the recipe asks for",
      "Run, then download the WebP",
    ],
    faq: [
      {
        q: "Why convert and compress?",
        a: "Conversion writes a modern WebP, then the compressor re-encodes it for a smaller file. Customize a copy and drop the last step if one pass is enough.",
      },
      {
        q: "Will the text stay readable?",
        a: "At 1600 px and quality 76, UI text and code screenshots usually stay crisp. Raise the width or quality in a custom copy for dense pages.",
      },
    ],
  },
})
