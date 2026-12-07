import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "redact-and-flatten",
  name: "Redact and Flatten a PDF",
  description:
    "Find text in a PDF, burn it out for good, then flatten the pages so the words are gone.",
  category: "pdf",
  keywords: ["redact pdf locally", "flatten pdf after redaction", "remove pdf text"],
  steps: [
    {
      tool: "pdf-redact",
      allowLegacy: true,
      ask: ["search"],
      values: {
        search: "Account number",
        matchCase: "false",
        wholeWord: "false",
        pages: "all",
        dpi: "150",
        padding: "2",
        outputName: "redacted.pdf",
      },
    },
    {
      tool: "pdf-flatten",
      values: { updateAppearances: true, removeMetadata: false, outputName: "flat.pdf" },
    },
  ],
  output: { naming: "{name}-flat.pdf" },
  copy: {
    howTo: [
      "Drop the PDF and type the text to remove",
      "The redactor burns out matches, then the flattener secures the form fields",
      "Download the flattened PDF",
    ],
    faq: [
      {
        q: "Is the redaction permanent?",
        a: "Yes. Matching pages are rasterized with black boxes and then flattened, so the removed words are no longer selectable text.",
      },
      {
        q: "What if the PDF is a scan?",
        a: "Redaction needs selectable text. A scanned page without a text layer must be OCR'd first, which this recipe does not do.",
      },
    ],
  },
})
