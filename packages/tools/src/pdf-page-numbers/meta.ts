import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_FORMAT = "Page {page} of {pages}"
const DEFAULT_COLOR = "#211D17"
const DEFAULT_OUTPUT_NAME = "numbered.pdf"

const POSITIONS = [
  "bottom-center",
  "bottom-right",
  "bottom-left",
  "top-center",
  "top-right",
  "top-left",
] as const

type Position = (typeof POSITIONS)[number]

const DEFAULT_POSITION: Position = "bottom-center"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const choiceOption = <V extends string>(
  value: string | undefined,
  fallback: V,
  allowed: ReadonlyArray<V>,
): V => {
  if (value === undefined) return fallback
  return allowed.includes(value as V) ? (value as V) : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const hexOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined) return fallback
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  return digits === undefined ? fallback : `#${digits}`
}

/**
 * Replaces the frozen Page Numbers page. The placeholder grammar, position
 * names, ranges and bottom/top offset math match the old run.
 */
export const meta = defineMeta({
  id: "pdf-page-numbers",
  kind: "job",
  icon: "hash",
  fields: {
    format: F.text("Format", DEFAULT_FORMAT, {
      hint: "Use {page} for the current number and {pages} for the total.",
    }),
    position: F.choice(
      "Position",
      DEFAULT_POSITION,
      [
        ["bottom-center", "Bottom center"],
        ["bottom-right", "Bottom right"],
        ["bottom-left", "Bottom left"],
        ["top-center", "Top center"],
        ["top-right", "Top right"],
        ["top-left", "Top left"],
      ],
      { control: "select" },
    ),
    startPage: F.number("Start on page", 1, {
      min: 1,
      step: 1,
      hint: "Set this to 2 to skip the cover.",
    }),
    startNumber: F.number("First number", 1, { min: 0, step: 1 }),
    fontSize: F.number("Text size", 10, { min: 6, max: 36, step: 1, unit: "pt" }),
    margin: F.number("Margin", 24, { min: 0, max: 120, step: 1, unit: "pt" }),
    color: F.color("Ink color", DEFAULT_COLOR),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Number",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-page-numbers",
      name: "Add Page Numbers",
      description:
        "Stamp page numbers on a PDF with a custom format, position and starting number.",
      category: "pdf",
      keywords: ["add page numbers", "pdf page numbers", "number pdf pages", "page counter"],
      copy: {
        example: "Page 1 of 12 · bottom center",
        howTo: [
          "Drop the PDF you want to number",
          "Write a format with {page} and {pages}, then pick a corner",
          "Number, then download the stamped PDF",
        ],
        faq: [
          {
            q: "Can I skip the cover?",
            a: "Yes. Set Start on page to 2, and optionally choose the first printed number.",
          },
          {
            q: "Which placeholders can I use?",
            a: "Use {page} for the current number and {pages} for the total page count.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format: options["format"] ?? DEFAULT_FORMAT,
    position: choiceOption(options["position"], DEFAULT_POSITION, POSITIONS),
    startPage: Math.max(1, Math.trunc(numberOption(options["startPage"], 1))),
    startNumber: Math.max(0, Math.trunc(numberOption(options["startNumber"], 1))),
    fontSize: clamp(numberOption(options["fontSize"], 10), 6, 36),
    margin: clamp(numberOption(options["margin"], 24), 0, 120),
    color: hexOption(options["color"], DEFAULT_COLOR),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
