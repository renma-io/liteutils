import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "code-screenshot",
  name: "Code Screenshot for Social",
  description:
    "Render a source file as a clean code image, then resize it to a social square for sharing.",
  category: "social",
  keywords: [
    "code screenshot",
    "code image for social",
    "share code picture",
    "code png",
    "snippet image",
  ],
  steps: [
    {
      tool: "code-to-image",
      values: {
        language: "typescript",
        theme: "dark",
        fontSize: 18,
        padding: 40,
        lineNumbers: true,
      },
      ask: ["language"],
    },
    {
      tool: "social-image-resizer",
      values: {
        platform: "instagram-square",
        fit: "contain",
        background: "#0b1020",
        format: "png",
      },
    },
  ],
  output: { naming: "{name}-social.png" },
  copy: {
    howTo: [
      "Drop a source file; the first step reads its text",
      "Pick the language so the colouring matches the file",
      "Run, then download the 1080 × 1080 PNG",
    ],
    faq: [
      {
        q: "Is the code uploaded to render the image?",
        a: "No. The file is read, the PNG is drawn on a canvas and the social square is resized in this tab. No font, syntax theme or image service is contacted.",
      },
      {
        q: "Why is the image square when the code is wide?",
        a: "The social step uses Fit inside, so the whole code image stays visible on the background colour. Change the step to Fill the frame in a custom copy if you prefer a crop.",
      },
      {
        q: "Does it work for any language?",
        a: "The renderer uses a small built-in keyword list for the common languages it offers. Plain text and unknown words stay readable; the colouring is a convenience, not a full parser.",
      },
    ],
  },
})
