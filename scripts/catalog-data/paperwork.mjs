import {
  checkboxField,
  colorField,
  numberField,
  options,
  selectField,
  textField,
  textareaField,
} from "./_helpers.mjs"

export default {
  "pdf-merge": {
    fields: [
      textField("outputName", "Output name", "merged.pdf", {
        hint: "PDFs merge in the order they were staged.",
      }),
    ],
    exampleInput: { outputName: "merged.pdf" },
  },
  "pdf-split": {
    fields: [
      selectField(
        "mode",
        "Split by",
        "ranges",
        options(
          ["ranges", "Page ranges"],
          ["each", "Every page"],
          ["chunks", "Every N pages"],
        ),
      ),
      textField("ranges", "Ranges", "1-2, 3", {
        hint: "One PDF per comma-separated range. Use 1-3, 4-8 or simply 1, 3, 5.",
      }),
      numberField("chunkSize", "Pages per file", 2, {
        min: 1,
        max: 500,
        step: 1,
        hint: "Used when Split by is Every N pages.",
      }),
    ],
    exampleInput: { mode: "ranges", ranges: "1-2, 3", chunkSize: "2" },
  },
  "pdf-compress": {
    fields: [
      selectField(
        "level",
        "Compression",
        "balanced",
        options(
          ["balanced", "Balanced — keep document info"],
          ["smallest", "Smallest — remove document info"],
        ),
      ),
      textField("outputName", "Output name", "compressed.pdf", {
        hint: "The original file is never changed.",
      }),
    ],
    exampleInput: { level: "balanced", outputName: "compressed.pdf" },
  },
  "pdf-organizer": {
    fields: [
      textareaField("order", "Page order", "1, 3, 2", {
        hint: "Page numbers in the order you want. Omit a page to delete it. Ranges such as 1-3 work too.",
        placeholder: "1, 3, 2, 4",
      }),
      textField("outputName", "Output name", "organized.pdf"),
    ],
    exampleInput: { order: "1, 3, 2", outputName: "organized.pdf" },
  },
  "pdf-sign": {
    fields: [
      textField("signature", "Signature", "Ada Lovelace", {
        placeholder: "Type your name",
        hint: "A typed signature, not a cryptographic certificate.",
      }),
      numberField("page", "Page", 2, {
        min: -999,
        max: 999,
        step: 1,
        hint: "Use -1 for the last page.",
      }),
      selectField(
        "position",
        "Position",
        "bottom-right",
        options(
          ["bottom-right", "Bottom right"],
          ["bottom-center", "Bottom center"],
          ["bottom-left", "Bottom left"],
          ["top-right", "Top right"],
          ["top-center", "Top center"],
          ["top-left", "Top left"],
          ["center", "Center"],
        ),
      ),
      numberField("size", "Signature size", 28, { min: 8, max: 72, step: 1, unit: "pt" }),
      selectField(
        "style",
        "Style",
        "italic",
        options(["italic", "Italic"], ["print", "Print"]),
      ),
      checkboxField("line", "Signature line", true),
      checkboxField("includeDate", "Add today's date", false),
      colorField("color", "Ink color", "#1F3A68"),
      textField("outputName", "Output name", "signed.pdf"),
    ],
    exampleInput: {
      signature: "Ada Lovelace",
      page: "2",
      position: "bottom-right",
      size: "28",
      style: "italic",
      line: "true",
      includeDate: "false",
      color: "#1F3A68",
      outputName: "signed.pdf",
    },
  },
  "pdf-redact": {
    fields: [
      textField("search", "Text to remove", "Account number", {
        placeholder: "Account number",
        hint: "Matching pages are flattened after the boxes are burned in.",
      }),
      checkboxField("matchCase", "Match case", false),
      checkboxField("wholeWord", "Whole words only", false),
      textField("pages", "Pages", "all", {
        hint: "Use all, 1-3, 5, or odd. Only these pages are searched.",
      }),
      numberField("dpi", "Render resolution", 150, {
        min: 72,
        max: 400,
        step: 1,
        unit: "DPI",
        hint: "300 keeps small print crisp; 150 is faster.",
      }),
      numberField("padding", "Box padding", 2, {
        min: 0,
        max: 24,
        step: 0.5,
        unit: "pt",
      }),
      textField("outputName", "Output name", "redacted.pdf"),
    ],
    exampleInput: {
      search: "Account number",
      matchCase: "false",
      wholeWord: "false",
      pages: "all",
      dpi: "150",
      padding: "2",
      outputName: "redacted.pdf",
    },
  },
  "pdf-watermark": {
    fields: [
      textField("text", "Watermark text", "DRAFT", {
        placeholder: "DRAFT",
      }),
      numberField("angle", "Angle", 45, {
        min: -90,
        max: 90,
        step: 1,
        unit: "°",
        hint: "45° is a rising diagonal; 0° is horizontal.",
      }),
      numberField("opacity", "Opacity", 20, { min: 1, max: 100, step: 1, unit: "%" }),
      numberField("size", "Text size", 64, { min: 8, max: 300, step: 1, unit: "pt" }),
      colorField("color", "Ink color", "#B23A2E"),
      textField("outputName", "Output name", "watermarked.pdf"),
    ],
    exampleInput: {
      text: "DRAFT",
      angle: "45",
      opacity: "20",
      size: "64",
      color: "#B23A2E",
      outputName: "watermarked.pdf",
    },
  },
  "pdf-page-numbers": {
    fields: [
      textField("format", "Format", "Page {page} of {pages}", {
        hint: "Use {page} for the current number and {pages} for the total.",
      }),
      selectField(
        "position",
        "Position",
        "bottom-center",
        options(
          ["bottom-center", "Bottom center"],
          ["bottom-right", "Bottom right"],
          ["bottom-left", "Bottom left"],
          ["top-center", "Top center"],
          ["top-right", "Top right"],
          ["top-left", "Top left"],
        ),
      ),
      numberField("startPage", "Start on page", 1, {
        min: 1,
        step: 1,
        hint: "Set this to 2 to skip the cover.",
      }),
      numberField("startNumber", "First number", 1, { min: 0, step: 1 }),
      numberField("fontSize", "Text size", 10, { min: 6, max: 36, step: 1, unit: "pt" }),
      numberField("margin", "Margin", 24, { min: 0, max: 120, step: 1, unit: "pt" }),
      colorField("color", "Ink color", "#211D17"),
      textField("outputName", "Output name", "numbered.pdf"),
    ],
    exampleInput: {
      format: "Page {page} of {pages}",
      position: "bottom-center",
      startPage: "1",
      startNumber: "1",
      fontSize: "10",
      margin: "24",
      color: "#211D17",
      outputName: "numbered.pdf",
    },
  },
  "images-to-pdf": {
    acceptMimes: ["image/*"],
    acceptExtensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".bmp", ".svg"],
    sample: "image",
    fields: [
      selectField(
        "pageSize",
        "Page size",
        "a4",
        options(["fit", "Fit to each image"], ["a4", "A4"], ["letter", "Letter"]),
      ),
      selectField(
        "orientation",
        "Orientation",
        "auto",
        options(["auto", "Auto"], ["portrait", "Portrait"], ["landscape", "Landscape"]),
      ),
      selectField(
        "fit",
        "Image fit",
        "contain",
        options(["contain", "Contain"], ["cover", "Cover"]),
      ),
      numberField("margin", "Margin", 24, { min: 0, max: 120, step: 1, unit: "pt" }),
      colorField("background", "Page background", "#FFFFFF"),
      textField("outputName", "Output name", "images.pdf"),
    ],
    exampleInput: {
      pageSize: "a4",
      orientation: "auto",
      fit: "contain",
      margin: "24",
      background: "#FFFFFF",
      outputName: "images.pdf",
    },
  },
  "pdf-to-images": {
    fields: [
      selectField("format", "Format", "png", options(["png", "PNG"], ["jpeg", "JPEG"])),
      numberField("dpi", "Resolution", 150, {
        min: 36,
        max: 600,
        step: 1,
        unit: "DPI",
        hint: "150 for screens, 300 for print.",
      }),
      textField("pages", "Pages", "all", {
        hint: "Use all, 1-3, 5, or odd.",
      }),
      numberField("quality", "JPEG quality", 90, {
        min: 10,
        max: 100,
        step: 1,
        unit: "%",
        hint: "PNG ignores this setting.",
      }),
      textField("prefix", "File prefix", "page", {
        hint: "Files are named report-page-01.png and so on.",
      }),
    ],
    exampleInput: {
      format: "png",
      dpi: "150",
      pages: "all",
      quality: "90",
      prefix: "page",
    },
  },
  "pdf-flatten": {
    fields: [
      checkboxField("updateAppearances", "Update field appearances", true, {
        hint: "Refresh the visible field values before flattening.",
      }),
      checkboxField("removeMetadata", "Remove document info", false),
      textField("outputName", "Output name", "flat.pdf"),
    ],
    exampleInput: {
      updateAppearances: "true",
      removeMetadata: "true",
      outputName: "flat.pdf",
    },
  },
  "pdf-compare": {
    fields: [
      selectField(
        "mode",
        "View",
        "summary",
        options(
          ["summary", "Summary report"],
          ["side-by-side", "Side by side"],
          ["difference", "Difference"],
        ),
      ),
      numberField("dpi", "Comparison resolution", 96, {
        min: 48,
        max: 200,
        step: 1,
        unit: "DPI",
        hint: "Used by side-by-side and difference views.",
      }),
      checkboxField("includeUnchanged", "Include unchanged pages", false),
      textField("outputName", "Output name", "comparison.pdf"),
    ],
    exampleInput: {
      mode: "summary",
      dpi: "96",
      includeUnchanged: "false",
      outputName: "comparison.pdf",
    },
  },
}
