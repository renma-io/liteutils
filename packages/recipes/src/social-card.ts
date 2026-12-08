import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "social-card",
  name: "Social Card",
  description:
    "Turn one photo into a share-ready 1200 × 630 card, resize it for the feed and save a compact WebP.",
  category: "social",
  keywords: ["social card", "social image recipe", "open graph image", "webp social card"],
  steps: [
    {
      tool: "social-image-maker",
      values: {
        width: 1200,
        height: 630,
        headline: "A clearer local card.",
        subline: "Built in the browser, ready to share.",
        textColor: "#F4F0E8",
        backgroundStyle: "gradient",
        background: "#1D2B53",
        backgroundEnd: "#E76F51",
        angle: 135,
        fit: "cover",
        overlay: 35,
        align: "left",
        vertical: "middle",
        fontScale: 100,
        padding: 8,
      },
    },
    {
      tool: "image-resize",
      mode: "each",
      values: {
        mode: "pixels",
        width: 1080,
        height: 1080,
        percent: 50,
        lockAspect: true,
      },
    },
    {
      tool: "image-compress",
      mode: "each",
      values: { format: "webp", quality: 82 },
    },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop a photo, or run with the built-in gradient",
      "The card is drawn at 1200 × 630, resized for the feed and encoded as WebP",
      "Download the finished social card",
    ],
    faq: [
      {
        q: "Do I need a photo?",
        a: "No. When the input is optional the card uses the gradient and text alone; dropping a photo fills the background behind the same text.",
      },
      {
        q: "Why resize and then compress?",
        a: "Resizing fixes the delivery width, then the WebP step keeps the file small without changing the card's wording or layout.",
      },
    ],
  },
})
