import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_SIGNATURE = "Ada Lovelace"
const DEFAULT_PAGE = 2
const DEFAULT_POSITION = "bottom-right"
const DEFAULT_SIZE = 28
const DEFAULT_STYLE = "italic"
const DEFAULT_COLOR = "#1F3A68"
const DEFAULT_OUTPUT_NAME = "signed.pdf"

const POSITIONS = [
  ["bottom-right", "Bottom right"],
  ["bottom-center", "Bottom center"],
  ["bottom-left", "Bottom left"],
  ["top-right", "Top right"],
  ["top-center", "Top center"],
  ["top-left", "Top left"],
  ["center", "Center"],
] as const
type Position = (typeof POSITIONS)[number][0]

const STYLES = ["italic", "print"] as const
type Style = (typeof STYLES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const positionOption = (value: string | undefined): Position =>
  POSITIONS.find(([position]) => position === value?.trim())?.[0] ?? DEFAULT_POSITION

const styleOption = (value: string | undefined): Style =>
  STYLES.find((style) => style === value?.trim()) ?? DEFAULT_STYLE

const hexOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined) return fallback
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return fallback
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return `#${full.toUpperCase()}`
}

/**
 * Replaces the frozen Ink Sign page as a workspace. Every option id, default
 * and range is the old form's; the signature is still a typed, visual mark,
 * never a cryptographic certificate.
 */
export const meta = defineMeta({
  id: "pdf-sign",
  kind: "workspace",
  icon: "pen",
  fields: {
    signature: F.text("Signature", DEFAULT_SIGNATURE, {
      placeholder: "Type your name",
      hint: "A typed signature, not a cryptographic certificate.",
    }),
    page: F.number("Page", DEFAULT_PAGE, {
      min: -999,
      max: 999,
      step: 1,
      hint: "Use -1 for the last page.",
    }),
    position: F.choice("Position", DEFAULT_POSITION, POSITIONS, { control: "select" }),
    size: F.number("Signature size", DEFAULT_SIZE, { min: 8, max: 72, step: 1, unit: "pt" }),
    style: F.choice("Style", DEFAULT_STYLE, [
      ["italic", "Italic"],
      ["print", "Print"],
    ]),
    line: F.toggle("Signature line", true),
    includeDate: F.toggle("Add today's date", false),
    color: F.color("Ink color", DEFAULT_COLOR),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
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
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-sign",
      name: "Sign PDF",
      description: "Draw or type a signature and place it on any page.",
      category: "pdf",
      keywords: ["sign pdf", "add signature", "pdf signature", "type signature", "fill and sign"],
      defaults: {
        signature: DEFAULT_SIGNATURE,
        page: DEFAULT_PAGE,
        position: DEFAULT_POSITION,
        size: DEFAULT_SIZE,
        style: DEFAULT_STYLE,
        line: true,
        includeDate: false,
        color: DEFAULT_COLOR,
        outputName: DEFAULT_OUTPUT_NAME,
      },
      copy: {
        example: "contract.pdf, page 4 → signed.pdf",
        howTo: [
          "Drop a PDF and type the name you want to sign with",
          "Choose the page, corner and ink, then check the preview",
          "Export, then download the signed PDF",
        ],
        faq: [
          {
            q: "Is this a certificate signature?",
            a: "No. It is a visual signature, not a cryptographic one.",
          },
          {
            q: "Which page does -1 sign?",
            a: "The last page. Any other negative page counts back from the end.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    signature: options["signature"] ?? DEFAULT_SIGNATURE,
    page: Math.trunc(clamp(numberOption(options["page"], DEFAULT_PAGE), -999, 999)),
    position: positionOption(options["position"]),
    size: clamp(numberOption(options["size"], DEFAULT_SIZE), 8, 72),
    style: styleOption(options["style"]),
    line: booleanOption(options["line"], true),
    includeDate: booleanOption(options["includeDate"], false),
    color: hexOption(options["color"], DEFAULT_COLOR),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
