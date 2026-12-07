import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "web-ready-image",
  name: "Web-Ready Image",
  description:
    "Sharpen one photo with a light unsharp mask, then convert it to a compact WebP for a faster page.",
  category: "images",
  keywords: [
    "sharpen image for web",
    "web-ready photo",
    "sharpen then webp",
    "optimize photo for website",
    "crisp web image",
  ],
  steps: [
    { tool: "image-effects", values: { effect: "sharpen", amount: 45 } },
    { tool: "image-convert", mode: "all", values: { format: "webp", quality: 82 } },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop the photo you want to publish",
      "The chain sharpens it lightly, then encodes a WebP at quality 82",
      "Save the smaller result from the run and use it on your page",
    ],
    faq: [
      {
        q: "Will sharpening make the photo look harsh?",
        a: "The unsharp mask is held at 45%, enough to restore edge contrast without the bright halos of heavy sharpening. Customize the recipe to raise or lower it.",
      },
      {
        q: "Why convert to WebP instead of PNG?",
        a: "WebP usually makes photos much smaller than PNG while keeping transparency. Current browsers display it; choose JPEG in a custom copy if you need an older fallback.",
      },
      {
        q: "Can I prepare several photos at once?",
        a: "This recipe is tuned for one photo per run, because the converter handles a single image. Save the first result, then run the next photo.",
      },
    ],
  },
})
