import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLOR = "#211D17"
const DEFAULT_FONT_SIZE = 10
const DEFAULT_MARGIN = 24
const POSITIONS = [
  ["bottom-right", "Bottom right"],
  ["bottom-center", "Bottom center"],
  ["bottom-left", "Bottom left"],
  ["top-right", "Top right"],
  ["top-center", "Top center"],
  ["top-left", "Top left"],
] as const

/**
 * One stamping job serves the three inventory rows. The preset locks `mode`
 * and hides the fields that do not belong to it. Standard fonts and pdf-lib
 * keep the whole run in the pooled worker with no external asset.
 */
export const meta = defineMeta({
  id: "pdf-stamp",
  kind: "job",
  icon: "stamp",
  fields: {
    mode: F.choice("Stamp", "date", [
      ["date", "Date"],
      ["bates", "Bates"],
      ["header-footer", "Header & footer"],
    ]),
    date: F.text("Date", "today", {
      placeholder: "today or YYYY-MM-DD",
      visibleWhen: { field: "mode", is: ["date"] },
      hint: "today uses the date this run starts. A fixed YYYY-MM-DD makes the stamp reproducible.",
    }),
    dateFormat: F.choice(
      "Date format",
      "long",
      [
        ["long", "December 8, 2026"],
        ["iso", "2026-12-08"],
        ["short", "12/08/26"],
      ],
      { control: "select", visibleWhen: { field: "mode", is: ["date"] } },
    ),
    prefix: F.text("Prefix", "BATES-", {
      visibleWhen: { field: "mode", is: ["bates"] },
      hint: "A case or exhibit prefix. The number follows it.",
    }),
    start: F.number("First number", 1, {
      min: 0,
      max: 9_999_999,
      step: 1,
      visibleWhen: { field: "mode", is: ["bates"] },
    }),
    digits: F.number("Digits", 6, {
      min: 1,
      max: 12,
      step: 1,
      visibleWhen: { field: "mode", is: ["bates"] },
      hint: "Zero-padding. A number longer than this is printed in full.",
    }),
    header: F.text("Header", "Confidential", {
      visibleWhen: { field: "mode", is: ["header-footer"] },
      hint: "Use {page}, {pages}, {date} or {title}. Leave empty to skip the header.",
    }),
    footer: F.text("Footer", "Page {page} of {pages}", {
      visibleWhen: { field: "mode", is: ["header-footer"] },
      hint: "Use {page}, {pages}, {date} or {title}. Leave empty to skip the footer.",
    }),
    position: F.choice("Position", "bottom-right", POSITIONS, {
      control: "select",
      visibleWhen: { field: "mode", is: ["date", "bates"] },
    }),
    fontSize: F.number("Text size", DEFAULT_FONT_SIZE, {
      min: 6,
      max: 36,
      step: 1,
      unit: "pt",
    }),
    margin: F.number("Margin", DEFAULT_MARGIN, {
      min: 0,
      max: 120,
      step: 1,
      unit: "pt",
    }),
    color: F.color("Ink colour", DEFAULT_COLOR),
    outputName: F.text("Output name", "stamped.pdf"),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Stamp",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-add-date",
      name: "Add Date to PDF",
      description:
        "Stamp today's date, or a fixed date, on every page of a PDF in a corner you choose.",
      category: "pdf",
      keywords: [
        "add date to pdf",
        "date stamp pdf",
        "pdf date",
        "timestamp pdf",
        "pdf footer date",
      ],
      locked: { mode: "date" },
      defaults: {
        date: "today",
        dateFormat: "long",
        position: "bottom-right",
        fontSize: DEFAULT_FONT_SIZE,
        margin: DEFAULT_MARGIN,
        color: DEFAULT_COLOR,
        outputName: "dated.pdf",
      },
      copy: {
        example: "today · December 8, 2026 · bottom right → dated.pdf",
        howTo: [
          "Drop the PDF you want to date",
          "Leave the date as today, or enter a fixed YYYY-MM-DD",
          "Pick a corner and stamp the new copy",
        ],
        faq: [
          {
            q: "Does it use my time zone?",
            a: "A ‘today’ stamp uses the local calendar date of this device when the run starts. A fixed date is used exactly as entered.",
          },
          {
            q: "Can I stamp a date range?",
            a: "Every page gets the same date. For a different date per page, run a stack with separate files or use Bates numbering for a sequence.",
          },
          {
            q: "Is the original changed?",
            a: "No. The stamped pages are written to a new PDF and the uploaded file is untouched. Nothing leaves the tab.",
          },
        ],
      },
    },
    {
      slug: "pdf-bates",
      name: "Bates Numbering",
      description:
        "Add sequential Bates numbers to every PDF page with a prefix, start value and zero padding.",
      category: "pdf",
      keywords: [
        "bates numbering",
        "bates stamp",
        "legal numbering",
        "pdf exhibit numbers",
        "sequential pdf numbers",
      ],
      locked: { mode: "bates" },
      defaults: {
        prefix: "BATES-",
        start: 1,
        digits: 6,
        position: "bottom-right",
        fontSize: DEFAULT_FONT_SIZE,
        margin: DEFAULT_MARGIN,
        color: DEFAULT_COLOR,
        outputName: "bates.pdf",
      },
      copy: {
        example: "BATES- · start 1 · 6 digits → BATES-000001 … BATES-000003",
        howTo: [
          "Drop the PDF to number",
          "Set the prefix, first number and zero padding",
          "Stamp, then download the sequentially numbered copy",
        ],
        faq: [
          {
            q: "What is Bates numbering?",
            a: "A legal and archival convention that gives every page a unique, sequential identifier so a record can be cited precisely. The prefix usually names the case or production.",
          },
          {
            q: "Can I continue from an earlier production?",
            a: "Yes. Set First number to the next value in the sequence. The number advances once per page from the first page of this file.",
          },
          {
            q: "What if the number is longer than the padding?",
            a: "It is printed in full. The Digits setting only adds leading zeros; it never cuts a number off.",
          },
        ],
      },
    },
    {
      slug: "pdf-header-footer",
      name: "PDF Header & Footer",
      description:
        "Add a running header and footer with page numbers, the date or the document title on every page.",
      category: "pdf",
      keywords: [
        "pdf header footer",
        "add header to pdf",
        "pdf page numbers",
        "pdf running header",
        "pdf footer text",
      ],
      locked: { mode: "header-footer" },
      defaults: {
        header: "Confidential",
        footer: "Page {page} of {pages}",
        fontSize: DEFAULT_FONT_SIZE,
        margin: DEFAULT_MARGIN,
        color: DEFAULT_COLOR,
        outputName: "stamped.pdf",
      },
      copy: {
        example: "Header “Confidential” · footer “Page 1 of 3” → stamped.pdf",
        howTo: [
          "Drop a PDF",
          "Write the header and footer, using {page}, {pages}, {date} or {title}",
          "Stamp, then download the new file",
        ],
        faq: [
          {
            q: "Which placeholders can I use?",
            a: "Use {page} for the current page, {pages} for the total, {date} for today and {title} for the document title or the file name when the title is empty.",
          },
          {
            q: "Can I remove the header on the cover?",
            a: "Not in this job. It applies the same header and footer to every page. Use a PDF page-range split first when the cover needs to stay clean.",
          },
          {
            q: "Does it overwrite existing text?",
            a: "It draws in the top and bottom margins. Keep the margin large enough for the existing content; the page itself is not cropped or reflowed.",
          },
        ],
      },
    },
  ],
})
