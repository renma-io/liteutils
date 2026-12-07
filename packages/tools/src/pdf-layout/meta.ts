import { F, defineMeta } from "@liteutils/toolkit"

export const MODE_OPTIONS = [
  ["booklet", "Booklet"],
  ["crop", "Crop"],
  ["nup", "N-up"],
  ["resize", "Resize"],
  ["margins", "Add margins"],
  ["alternate", "Interleave scans"],
] as const

const PAPER_OPTIONS = [
  ["a4", "A4"],
  ["letter", "US Letter"],
  ["legal", "US Legal"],
] as const

const ORIENTATION_OPTIONS = [
  ["auto", "Auto"],
  ["portrait", "Portrait"],
  ["landscape", "Landscape"],
] as const

const PER_SHEET_OPTIONS = [
  ["2", "2 pages"],
  ["4", "4 pages"],
  ["6", "6 pages"],
  ["9", "9 pages"],
] as const

const FIT_OPTIONS = [
  ["contain", "Fit inside (keep proportions)"],
  ["stretch", "Stretch to fill the sheet"],
] as const

const BACK_OPTIONS = [
  ["reverse", "Reverse the second scan"],
  ["keep", "Keep the second scan's order"],
] as const

/**
 * One local PDF job serves the six inventory layout pages. The preset locks
 * `mode`, so each page exposes only the settings that imposition can use.
 * Every mode is pure pdf-lib: no upload, canvas or network call.
 */
export const meta = defineMeta({
  id: "pdf-layout",
  kind: "job",
  icon: "layers",
  fields: {
    mode: F.choice("Operation", "booklet", MODE_OPTIONS, {
      hint: "Each preset opens one operation; the other controls stay hidden.",
    }),
    paper: F.choice("Paper", "a4", PAPER_OPTIONS, {
      visibleWhen: { field: "mode", is: ["booklet", "nup", "resize"] },
      hint: "Booklets always use a landscape sheet.",
    }),
    orientation: F.choice("Orientation", "auto", ORIENTATION_OPTIONS, {
      visibleWhen: { field: "mode", is: ["nup", "resize"] },
      hint: "Auto uses landscape for a two-page sheet and portrait for the larger grids.",
    }),
    perSheet: F.choice("Pages per sheet", "2", PER_SHEET_OPTIONS, {
      visibleWhen: { field: "mode", is: ["nup"] },
      hint: "Pages are placed left to right, then top to bottom.",
    }),
    margin: F.number("Sheet margin", 10, {
      min: 0,
      max: 50,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["booklet", "nup", "margins"] },
      hint: "The margin is added on every side. For Add margins, it is added around each page.",
    }),
    gutter: F.number("Gutter", 0, {
      min: 0,
      max: 30,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["booklet", "nup"] },
      hint: "Space between neighbouring pages on the same sheet.",
    }),
    fit: F.choice("Page fit", "contain", FIT_OPTIONS, {
      visibleWhen: { field: "mode", is: ["resize"] },
      hint: "Fit inside can leave white bars; stretch may distort the page.",
    }),
    cropTop: F.number("Top crop", 5, {
      min: 0,
      max: 500,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    cropRight: F.number("Right crop", 5, {
      min: 0,
      max: 500,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    cropBottom: F.number("Bottom crop", 5, {
      min: 0,
      max: 500,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    cropLeft: F.number("Left crop", 5, {
      min: 0,
      max: 500,
      step: 1,
      unit: "mm",
      visibleWhen: { field: "mode", is: ["crop"] },
    }),
    backOrder: F.choice("Second scan order", "reverse", BACK_OPTIONS, {
      visibleWhen: { field: "mode", is: ["alternate"] },
      hint: "A stack flipped over for the second pass usually scans the backs in reverse order.",
    }),
    outputName: F.text("Output name", "", {
      placeholder: "Named after the input PDF",
      hint: "Leave blank to use a name based on the input.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
    max: 2,
  },
  sample: "pdf",
  primaryAction: "Arrange",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-booklet",
      name: "PDF Booklet Maker",
      description: "Impose a PDF as a saddle-stitch booklet with two pages per landscape sheet.",
      category: "pdf",
      alsoIn: [],
      keywords: ["pdf booklet", "booklet maker", "saddle stitch", "impose pdf", "print booklet"],
      locked: { mode: "booklet" },
      copy: {
        example: "8-page guide → two landscape sheets printed double-sided",
        howTo: [
          "Drop the PDF you want to print as a booklet",
          "Pick the paper and a sheet margin",
          "Download the imposed PDF and print it double-sided, flipping on the short edge",
        ],
        faq: [
          {
            q: "Why does the page count grow?",
            a: "A saddle-stitch booklet is made of four-page folds. The last sheet is padded with blank pages when the source is not a multiple of four.",
          },
          {
            q: "Which way should I flip the paper?",
            a: "Print double-sided, flipping on the short edge. The back side is already imposed in the order a folded booklet needs.",
          },
        ],
      },
    },
    {
      slug: "pdf-crop",
      name: "Crop PDF",
      description: "Trim a numeric crop box from every page of a PDF, in millimetres.",
      category: "pdf",
      alsoIn: [],
      keywords: ["crop pdf", "trim pdf margins", "pdf crop box", "cut pdf pages", "pdf trimmer"],
      locked: { mode: "crop" },
      copy: {
        example: "10 mm from every edge → a tighter, smaller page box",
        howTo: [
          "Drop the PDF you want to trim",
          "Set the top, right, bottom and left crop in millimetres",
          "Download the cropped PDF",
        ],
        faq: [
          {
            q: "Does cropping delete content?",
            a: "The cropped area moves outside the page box, so it is no longer part of the visible page. Keep the original if you may need the trimmed edge later.",
          },
          {
            q: "Can I crop each page differently?",
            a: "This tool applies one numeric crop box to every page. Split the PDF first if the pages need different trims.",
          },
        ],
      },
    },
    {
      slug: "pdf-interleave",
      name: "Merge Front & Back Scans",
      description: "Interleave two PDFs, putting each front scan next to its back scan.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "interleave pdf",
        "front and back scans",
        "merge scans",
        "duplex scan",
        "alternate pages",
      ],
      locked: { mode: "alternate" },
      copy: {
        example: "fronts.pdf + backs.pdf → front 1, back 1, front 2, back 2 …",
        howTo: [
          "Drop the front scan first and the back scan second",
          "Choose whether the second scan is in reverse order",
          "Download the interleaved PDF",
        ],
        faq: [
          {
            q: "Why reverse the second scan?",
            a: "When a stack is flipped over for the second pass, the backs usually come out in reverse order. Reversing them restores the page pairs. Choose Keep when your scanner already ordered them forwards.",
          },
          {
            q: "What if the two scans have different page counts?",
            a: "The remaining pages are appended after the pairs run out, so no scanned page is dropped. Equal page counts produce the cleanest pairs.",
          },
        ],
      },
    },
    {
      slug: "pdf-margins",
      name: "Add Margins to PDF",
      description: "Add an even white margin around every page without shrinking its content.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "add margins to pdf",
        "pdf margins",
        "increase pdf margins",
        "printable margin",
        "pad pdf",
      ],
      locked: { mode: "margins" },
      copy: {
        example: "5 mm on every side → each page grows by 10 mm in both directions",
        howTo: [
          "Drop the PDF that needs more white space",
          "Choose the margin in millimetres",
          "Download the padded PDF",
        ],
        faq: [
          {
            q: "Does the content get smaller?",
            a: "No. The page box grows around the original content, so the printed page keeps its scale and gains a white border.",
          },
          {
            q: "Is the margin added to the existing margin?",
            a: "Yes. It is extra white space around the page's current visible box, not a replacement for the PDF's own margins.",
          },
        ],
      },
    },
    {
      slug: "pdf-n-up",
      name: "N-up PDF (Pages per Sheet)",
      description: "Place 2, 4, 6 or 9 PDF pages on each sheet, with margins and a gutter.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "n-up pdf",
        "pages per sheet",
        "2 up pdf",
        "4 up pdf",
        "print multiple pages per sheet",
      ],
      locked: { mode: "nup" },
      copy: {
        example: "12 pages, 4 per sheet → three portrait sheets",
        howTo: [
          "Drop the PDF you want to print",
          "Choose pages per sheet, paper and orientation",
          "Download the N-up PDF and print it at 100%",
        ],
        faq: [
          {
            q: "In which order are pages placed?",
            a: "Left to right, then top to bottom. A two-page sheet uses landscape; larger grids use portrait unless you choose otherwise.",
          },
          {
            q: "Are the source pages rotated?",
            a: "Each page is scaled to fit its cell without changing its proportions. The source rotation is respected, and empty cells at the end stay blank.",
          },
        ],
      },
    },
    {
      slug: "pdf-resize",
      name: "Resize PDF Pages",
      description: "Scale every PDF page to A4, US Letter or US Legal, portrait or landscape.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "resize pdf",
        "change pdf page size",
        "pdf to a4",
        "scale pdf pages",
        "pdf page dimensions",
      ],
      locked: { mode: "resize" },
      copy: {
        example: "mixed page sizes → a uniform A4 document",
        howTo: [
          "Drop the PDF you want to resize",
          "Choose the paper, orientation and fit",
          "Download the resized PDF",
        ],
        faq: [
          {
            q: "What does Fit inside do?",
            a: "It scales each page until the whole page fits on the target sheet, which can leave white bars. Stretch fills the sheet and may distort the page.",
          },
          {
            q: "Does resizing change the page count?",
            a: "No. Every source page becomes one target page; only its page box and scale change.",
          },
        ],
      },
    },
  ],
})
