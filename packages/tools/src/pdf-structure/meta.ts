import { F, defineMeta } from "@liteutils/toolkit"

/**
 * One worker job renders six focused PDF reports from one shared low-level
 * scan. Every preset locks the view, so the same page code serves the six
 * inventory entries without inventing a seventh URL.
 */
export const meta = defineMeta({
  id: "pdf-structure",
  kind: "job",
  icon: "layers",
  fields: {
    view: F.choice(
      "Report",
      "structure",
      [
        ["overview", "Overview"],
        ["pages", "Pages"],
        ["fonts", "Fonts"],
        ["colors", "Color spaces"],
        ["structure", "Structure"],
        ["version", "Version"],
      ],
      {
        control: "select",
        hint: "Each focused page locks one report. The PDF Structure Inspector keeps the full document view.",
      },
    ),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "pdf",
  primaryAction: "Inspect",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "pdf-color-space",
      name: "PDF Color Space Inspector",
      description:
        "List every image and explicit colour operator in a PDF, with the color space each page actually uses.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf color space",
        "pdf colors",
        "pdf cmyk",
        "pdf rgb",
        "pdf image colors",
      ],
      locked: { view: "colors" },
      copy: {
        example: "poster.pdf → 6 images · 4 DeviceRGB, 2 DeviceCMYK · 18 colour operators",
        howTo: [
          "Drop one PDF",
          "Read the image XObjects and the fill and stroke colour operators",
          "Check mixed RGB and CMYK pages before sending the file to print",
        ],
        faq: [
          {
            q: "Why do RGB and CMYK both appear?",
            a: "A PDF can mix spaces page by page. Images keep their own encoded space, while vector text and shapes can set DeviceRGB, DeviceCMYK or a named resource.",
          },
          {
            q: "What does ICCBased mean?",
            a: "ICCBased spaces carry an embedded colour profile. The report shows the component count from that profile but does not convert the colours.",
          },
        ],
      },
    },
    {
      slug: "pdf-fonts",
      name: "PDF Font Inspector",
      description:
        "Show every font a PDF uses, whether it is embedded, its encoding and the pages it appears on.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf fonts",
        "pdf font inspector",
        "embedded fonts",
        "pdf font list",
        "pdf unicode",
      ],
      locked: { view: "fonts" },
      copy: {
        example: "report.pdf → Helvetica (Type1, not embedded) · pages 1-3",
        howTo: [
          "Drop one PDF",
          "Read the font names, types and encodings",
          "Check which fonts are embedded before sharing or printing the file",
        ],
        faq: [
          {
            q: "What does “not embedded” mean?",
            a: "The reader must supply that font locally. Embedded fonts travel inside the PDF as a FontFile, FontFile2 or FontFile3 stream.",
          },
          {
            q: "Why does a font show a page range?",
            a: "The range lists the pages whose resources reference that font object. A font used once can still cover several pages.",
          },
        ],
      },
    },
    {
      slug: "pdf-page-counter",
      name: "PDF Page Counter",
      description:
        "Count the pages in a PDF and see its version, file size and page sizes at a glance.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf page count",
        "count pdf pages",
        "pdf page counter",
        "how many pages",
        "pdf size",
      ],
      locked: { view: "overview" },
      copy: {
        example: "contract.pdf → 12 pages · Letter portrait · 184 KB",
        howTo: [
          "Drop one PDF",
          "Read the exact page count and PDF version",
          "Check the page-size summary before printing",
        ],
        faq: [
          {
            q: "Does a blank page count?",
            a: "Yes. Every page-tree leaf counts, including blank pages that have no text or graphics.",
          },
          {
            q: "Is the file uploaded?",
            a: "No. The PDF is read locally in a worker and the report stays in this tab.",
          },
        ],
      },
    },
    {
      slug: "pdf-page-dimensions",
      name: "PDF Page Size & Orientation",
      description:
        "Read every page's size, orientation, rotation and standard paper name in points, inches and millimetres.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf page size",
        "pdf dimensions",
        "pdf orientation",
        "pdf paper size",
        "pdf media box",
      ],
      locked: { view: "pages" },
      copy: {
        example: "mixed.pdf → page 1 Letter portrait · page 2 A4 landscape 90°",
        howTo: [
          "Drop one PDF",
          "Read each page's MediaBox, orientation and rotation",
          "Find custom sizes and pages that need rotating before printing",
        ],
        faq: [
          {
            q: "Why is a rotated page still Letter?",
            a: "Rotation is separate from the MediaBox. The paper name comes from the box, while orientation accounts for the page rotation.",
          },
          {
            q: "What if a page has no readable size?",
            a: "The page is counted and listed as unknown. A missing or malformed MediaBox does not hide the rest of the document.",
          },
        ],
      },
    },
    {
      slug: "pdf-structure",
      name: "PDF Structure Inspector",
      description:
        "Inspect a PDF's pages, metadata, fonts, images, attachments, forms and document features in one report.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf structure",
        "pdf inspector",
        "pdf metadata",
        "pdf objects",
        "pdf catalog",
      ],
      locked: { view: "structure" },
      copy: {
        example: "manual.pdf → 48 pages · 2 fonts · 7 images · tagged · no attachments",
        howTo: [
          "Drop one PDF",
          "Read the document summary, metadata and feature table",
          "Open the JSON report when you need the exact object counts",
        ],
        faq: [
          {
            q: "What counts as an object?",
            a: "The report counts indirect objects loaded from the PDF, including the catalog, page tree, fonts, images, streams and metadata.",
          },
          {
            q: "Why are some values unknown?",
            a: "A PDF can omit optional metadata or contain a malformed resource. Missing values are shown as unknown or noted separately instead of stopping the scan.",
          },
        ],
      },
    },
    {
      slug: "pdf-version",
      name: "PDF Version Checker",
      description:
        "Read a PDF's header and catalog version, spot version overrides and see whether the file is linearized.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf version",
        "pdf version checker",
        "pdf 1.7",
        "pdf linearized",
        "pdf header",
      ],
      locked: { view: "version" },
      copy: {
        example: "scan.pdf → header 1.4 · catalog 1.7 · linearized no",
        howTo: [
          "Drop one PDF",
          "Compare the header and catalog version values",
          "Check the PDF/A and PDF/UA declarations and the linearized flag",
        ],
        faq: [
          {
            q: "Which version is authoritative?",
            a: "A reader uses the newer of the header version and the catalog Version entry. The report shows both so an override is visible.",
          },
          {
            q: "What does linearized mean?",
            a: "A linearized PDF is arranged for fast web viewing: the first page can be read before the whole file arrives. It does not change the PDF version.",
          },
        ],
      },
    },
  ],
})
