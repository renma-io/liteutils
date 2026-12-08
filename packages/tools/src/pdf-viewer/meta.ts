import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_PAGE = 1
const DEFAULT_DPI = 150

/**
 * The viewer is an editor: the page, zoom and export are live workspace state.
 * The optional batch renders one page to PNG so the page can still be a recipe
 * step without pretending the whole document is a one-shot transform.
 */
export const meta = defineMeta({
  id: "pdf-viewer",
  kind: "workspace",
  icon: "eye",
  fields: {
    page: F.number("Page", DEFAULT_PAGE, {
      min: 1,
      max: 5000,
      step: 1,
      hint: "The page shown when the PDF opens and the page the batch export uses.",
    }),
    dpi: F.number("Export resolution", DEFAULT_DPI, {
      min: 36,
      max: 600,
      step: 6,
      unit: "DPI",
      hint: "Only the PNG export uses this; the on-screen preview fits the panel.",
    }),
    outputName: F.text("File name", "page.png", {
      hint: "The screenshot preset starts with screenshot.png; the original PDF is never changed.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "pdf-viewer",
      name: "PDF Viewer",
      description:
        "Open a PDF locally, page through it at a readable zoom and export the current page as a PNG screenshot.",
      category: "pdf",
      keywords: ["pdf viewer", "view pdf online", "open pdf", "pdf reader", "pdf page preview"],
      defaults: { page: DEFAULT_PAGE, dpi: DEFAULT_DPI, outputName: "page.png" },
      copy: {
        example: "a two-page PDF → page 2 visible at 100% and a PNG screenshot of it",
        howTo: [
          "Drop a PDF; page 1 is rendered in this tab",
          "Move between pages and set the preview zoom",
          "Export the current page as a PNG when you need an image",
        ],
        faq: [
          {
            q: "Is the PDF uploaded to render it?",
            a: "No. The file is read into this tab and rendered by the bundled PDF engine. No page, text or image is sent to a server, and the exported preview is created from the local canvas.",
          },
          {
            q: "Can I select text or use links?",
            a: "No. This viewer draws each page as an image so it stays a simple, predictable local preview. Text selection, forms, annotations and clickable links belong to a full PDF application; use the PDF tools here to inspect text or edit pages.",
          },
          {
            q: "Why does a scanned page look different from a text page?",
            a: "A scanned PDF is already an image, so the viewer shows that image. A text PDF is rasterised at the current preview scale; zooming in re-renders it at higher resolution rather than magnifying a fixed screenshot.",
          },
        ],
      },
    },
    {
      slug: "pdf-screenshot",
      name: "PDF Screenshot",
      description:
        "Render one page of a local PDF as a PNG screenshot at a chosen resolution, ready to paste or share.",
      category: "pdf",
      keywords: [
        "pdf screenshot",
        "pdf to png",
        "capture pdf page",
        "pdf page image",
        "save pdf page as image",
      ],
      defaults: { page: DEFAULT_PAGE, dpi: 150, outputName: "screenshot.png" },
      copy: {
        example: "page 1 of a handout at 150 DPI → a 1240 × 1754 PNG of the page",
        howTo: [
          "Drop the PDF and move to the page you need",
          "Set the export resolution; 150 DPI is a good screen copy",
          "Export PNG and download the captured page",
        ],
        faq: [
          {
            q: "What resolution should I choose?",
            a: "150 DPI matches a readable screen image; 300 DPI is the usual print target and makes a much larger PNG. The preview and the export use separate scales, so you can inspect at 100% and export at a higher resolution.",
          },
          {
            q: "Does it capture the whole document?",
            a: "No. The screenshot is exactly the page currently shown in the viewer. The optional recipe batch renders the page set in the Page field, which is page 1 by default.",
          },
          {
            q: "Are annotations included?",
            a: "Only marks that are already part of the PDF page are rendered. Browser comments, highlights from another app and dynamic form values that pdf.js does not paint are not added by this capture.",
          },
        ],
      },
    },
  ],
})
