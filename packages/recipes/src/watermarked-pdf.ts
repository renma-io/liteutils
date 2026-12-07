import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "watermarked-pdf",
  name: "Watermarked Share Copy",
  description:
    "Stamp a draft watermark on a PDF, then compress it into a lighter file for sending.",
  category: "pdf",
  keywords: ["watermark pdf", "compress watermarked pdf", "draft pdf"],
  steps: [
    {
      tool: "pdf-watermark",
      values: {
        text: "DRAFT",
        angle: 45,
        opacity: 20,
        size: 64,
        color: "#B23A2E",
        outputName: "watermarked.pdf",
      },
    },
    { tool: "pdf-compress", values: { level: "balanced", outputName: "share.pdf" } },
  ],
  output: { naming: "{name}.pdf" },
  copy: {
    howTo: [
      "Drop a PDF",
      "The recipe adds the watermark, then compresses the result",
      "Download the smaller share copy",
    ],
    faq: [
      {
        q: "Can I change the watermark?",
        a: "Customize saves a copy, then edit the text, angle, size, colour or opacity on the watermark step.",
      },
      {
        q: "Does compression remove the watermark?",
        a: "No. The watermark is drawn into the page content before the second step compresses the document.",
      },
    ],
  },
})
