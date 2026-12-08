import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DATA = "LITEUTILS-2026"
const DEFAULT_MODULE_WIDTH = 2
const DEFAULT_HEIGHT = 80
const DEFAULT_QUIET_ZONE = 10

/**
 * One SVG barcode generator serves the three inventory rows. The preset locks
 * the symbology so the page can show the right input hint, while the general
 * Barcode Generator leaves the choice visible. Code 128 covers text; EAN-13
 * and UPC-A validate or calculate the retail check digit.
 */
export const meta = defineMeta({
  id: "barcode-generator",
  kind: "compute",
  layout: "form",
  icon: "grid",
  output: "svg",
  fields: {
    format: F.choice(
      "Symbology",
      "code128",
      [
        ["code128", "Code 128"],
        ["ean13", "EAN-13"],
        ["upca", "UPC-A"],
      ],
      { control: "segmented" },
    ),
    data: F.text("Data", DEFAULT_DATA, {
      placeholder: "LITEUTILS-2026",
      hint: "Code 128 takes printable text. EAN-13 and UPC-A take digits; leave the check digit off and it is calculated.",
    }),
    moduleWidth: F.number("Module width", DEFAULT_MODULE_WIDTH, {
      min: 1,
      max: 10,
      step: 1,
      unit: "px",
      hint: "The width of one bar or space. Two pixels prints cleanly at normal label sizes.",
    }),
    height: F.number("Bar height", DEFAULT_HEIGHT, {
      min: 40,
      max: 200,
      step: 2,
      unit: "px",
    }),
    quietZone: F.number("Quiet zone", DEFAULT_QUIET_ZONE, {
      min: 0,
      max: 30,
      step: 1,
      unit: "modules",
      hint: "Keep at least 10 modules of white space on each side for a reliable scan.",
    }),
    showText: F.toggle("Show the number below", true),
  },
  presets: [
    {
      slug: "barcode-generator",
      name: "Barcode Generator",
      description:
        "Turn text or digits into a crisp Code 128, EAN-13 or UPC-A SVG barcode locally.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "barcode generator",
        "make a barcode",
        "code 128",
        "ean 13",
        "upc a",
        "barcode svg",
      ],
      defaults: {
        format: "code128",
        data: DEFAULT_DATA,
        moduleWidth: DEFAULT_MODULE_WIDTH,
        height: DEFAULT_HEIGHT,
        quietZone: DEFAULT_QUIET_ZONE,
        showText: true,
      },
      copy: {
        example: "LITEUTILS-2026 → a Code 128 label · 154 × 102 px",
        howTo: [
          "Pick Code 128 for text, or EAN-13 / UPC-A for retail digits",
          "Type the data and adjust the module width, height and quiet zone",
          "Download the SVG or copy it into a label layout",
        ],
        faq: [
          {
            q: "Which barcode should I use?",
            a: "Code 128 is the flexible choice for inventory and asset tags. EAN-13 and UPC-A are retail standards with a fixed 13 or 12 digit structure and a check digit.",
          },
          {
            q: "Does it verify the check digit?",
            a: "Yes. Enter 12 digits for EAN-13 or 11 for UPC-A and the tool calculates the last digit. Enter all 13 or 12 and a wrong check digit is reported instead of silently replaced.",
          },
          {
            q: "Will a phone scanner read it?",
            a: "A crisp SVG with a quiet zone of at least 10 modules scans reliably. Keep the label at its intended physical size and avoid shrinking the module width below two pixels for print.",
          },
        ],
      },
    },
    {
      slug: "ean-barcode",
      name: "EAN-13 Barcode",
      description:
        "Make an EAN-13 retail barcode, calculate or check the last digit and download a clean SVG.",
      category: "utilities",
      keywords: ["ean 13", "ean barcode", "retail barcode", "product barcode", "gtin 13"],
      locked: { format: "ean13" },
      defaults: { data: "4006381333931" },
      copy: {
        example: "400638133393 → check digit 1 → 4006381333931",
        howTo: [
          "Type 12 digits, or paste all 13 with the check digit",
          "Read the calculated check digit and the module count",
          "Download the SVG for a label or packaging proof",
        ],
        faq: [
          {
            q: "What if I only have 12 digits?",
            a: "That is the normal case. EAN-13 is 12 data digits plus a check digit; the tool appends the correct one.",
          },
          {
            q: "Why was my 13-digit code rejected?",
            a: "The last digit must match the check digit calculated from the first 12. A mismatch usually means a digit was mistyped. Remove the last digit to let the tool recalculate it.",
          },
          {
            q: "Is this a GTIN-13?",
            a: "Yes. EAN-13 and GTIN-13 use the same 13-digit structure; the check digit is calculated the same way.",
          },
        ],
      },
    },
    {
      slug: "upc-barcode",
      name: "UPC-A Barcode",
      description:
        "Create a UPC-A barcode for North American retail, with the check digit calculated locally.",
      category: "utilities",
      keywords: ["upc a", "upc barcode", "retail barcode", "product code", "gtin 12"],
      locked: { format: "upca" },
      defaults: { data: "036000291452" },
      copy: {
        example: "03600029145 → check digit 2 → 036000291452",
        howTo: [
          "Type 11 digits, or paste all 12 with the check digit",
          "Check the calculated digit and the label preview",
          "Download the SVG and place it on the product artwork",
        ],
        faq: [
          {
            q: "How is UPC-A different from EAN-13?",
            a: "UPC-A has 12 digits and EAN-13 has 13. A UPC-A code is often written as an EAN-13 with a leading zero, but the two symbols are laid out differently.",
          },
          {
            q: "Does the tool add a leading zero?",
            a: "No. It keeps the 12-digit UPC-A structure you entered. Add a leading zero yourself only when a system expects GTIN-13.",
          },
          {
            q: "Can I use this on a shipping label?",
            a: "UPC-A is a retail product code, not a carrier barcode. Use the carrier's own format for parcels.",
          },
        ],
      },
    },
  ],
})
