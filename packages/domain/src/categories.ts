import { Schema } from "effect"

/**
 * The public categories from ADR 0005. The order here is the order in the
 * sidebar and on the home page; `order` carries the same sequence as data so
 * consumers that serialize a category keep it.
 */
export const CATEGORY_IDS = [
  "images",
  "pdf",
  "media",
  "developer",
  "data",
  "text",
  "design",
  "utilities",
  "business",
  "social",
  "security",
  "files",
  "kitchen",
  "health",
] as const

export const CategoryId = Schema.Literals(CATEGORY_IDS)
export type CategoryId = typeof CategoryId.Type

/**
 * The twelve drawers of the pre-ADR-0005 catalog. They survive to decode v1
 * recipe steps and redirect the old category URLs; new code uses `CategoryId`
 * and maps these ids through `LEGACY_CATEGORY_MAP`.
 */
export const LEGACY_DRAWER_IDS = [
  "paperwork",
  "snapshots",
  "motion",
  "code",
  "words",
  "studio",
  "ledger",
  "desk",
  "signal",
  "everyday",
  "kitchen",
  "body",
] as const

export const LegacyDrawerId = Schema.Literals(LEGACY_DRAWER_IDS)
export type LegacyDrawerId = typeof LegacyDrawerId.Type

export const Category = Schema.Struct({
  id: CategoryId,
  name: Schema.String,
  tagline: Schema.String,
  description: Schema.String,
  accent: Schema.String,
  icon: Schema.String,
  order: Schema.Int,
  legacyIds: Schema.Array(LegacyDrawerId),
})
export type Category = typeof Category.Type

/**
 * The category list in display order. Every legacy drawer id belongs to
 * exactly one category through `legacyIds`; the map below exposes the same
 * relation for the legacy redirect and catalog decoding paths.
 */
export const CATEGORIES = [
  {
    id: "images",
    name: "Images",
    tagline: "Pixels in, pixels out.",
    description: "Resize, convert, crop, and clean up images without sending a pixel anywhere.",
    accent: "#E9A23B",
    icon: "camera",
    order: 1,
    legacyIds: ["snapshots"],
  },
  {
    id: "pdf",
    name: "PDF",
    tagline: "The paper trail, minus the printer.",
    description:
      "Merge, split, sign, redact, and inspect PDFs. Every page is processed in this tab.",
    accent: "#E4572E",
    icon: "folder",
    order: 2,
    legacyIds: ["paperwork"],
  },
  {
    id: "media",
    name: "Media",
    tagline: "Clips, tones, and time.",
    description:
      "Trim clips, pull sound, and measure waveforms with the browser's own media stack.",
    accent: "#8B7BB5",
    icon: "waveform",
    order: 3,
    legacyIds: ["motion"],
  },
  {
    id: "developer",
    name: "Developer",
    tagline: "Tidy the machine.",
    description: "Format, convert, diff, hash, and decode the small things that interrupt a build.",
    accent: "#5B8DB8",
    icon: "terminal",
    order: 4,
    legacyIds: ["code"],
  },
  {
    id: "data",
    name: "Data",
    tagline: "Rows in, answers out.",
    description:
      "Shape, convert, and check structured data: CSV, JSON, tables, and the rows between.",
    accent: "#4F8A73",
    icon: "table",
    order: 5,
    legacyIds: [],
  },
  {
    id: "text",
    name: "Text",
    tagline: "Make the sentence behave.",
    description: "Count, clean, sort, and reshape text without leaving the page.",
    accent: "#2A9D8F",
    icon: "text",
    order: 6,
    legacyIds: ["words"],
  },
  {
    id: "design",
    name: "Design",
    tagline: "Color, type, and the page.",
    description:
      "Pick colors, check contrast, build scales, and export CSS from a local drafting table.",
    accent: "#A495C9",
    icon: "palette",
    order: 7,
    legacyIds: ["studio"],
  },
  {
    id: "utilities",
    name: "Utilities",
    tagline: "The small things that save a tab.",
    description: "Convert units, compare time zones, and settle tiny questions fast.",
    accent: "#C98262",
    icon: "compass",
    order: 8,
    legacyIds: ["everyday"],
  },
  {
    id: "business",
    name: "Business",
    tagline: "Money on one line.",
    description:
      "Loans, invoices, margins, and everyday money math with the numbers kept on your side.",
    accent: "#7A9E7E",
    icon: "receipt",
    order: 9,
    legacyIds: ["ledger"],
  },
  {
    id: "social",
    name: "Social",
    tagline: "Sized for the feed.",
    description: "Crop, caption, and size posts for every feed, with no account and no upload.",
    accent: "#C66A8D",
    icon: "sparkles",
    order: 10,
    legacyIds: [],
  },
  {
    id: "security",
    name: "Security",
    tagline: "Keep the private things private.",
    description:
      "Passwords, keys, TOTP codes, and metadata checks built on Web Crypto and your own clock.",
    accent: "#B23A2E",
    icon: "lock",
    order: 11,
    legacyIds: ["signal"],
  },
  {
    id: "files",
    name: "Files",
    tagline: "Files, folders, and archives.",
    description: "Bundle, inspect, rename, and compare files without an upload form.",
    accent: "#B86B4B",
    icon: "drawer",
    order: 12,
    legacyIds: ["desk"],
  },
  {
    id: "kitchen",
    name: "Kitchen",
    tagline: "Cooking math for real kitchens.",
    description: "Scale recipes, match pans, and dial in dough without a spreadsheet.",
    accent: "#8DAF91",
    icon: "pot",
    order: 13,
    legacyIds: ["kitchen"],
  },
  {
    id: "health",
    name: "Health",
    tagline: "Numbers for the meat suit.",
    description: "Body, pace, sleep, and training estimates that stay on the device.",
    accent: "#C98262",
    icon: "pulse",
    order: 14,
    legacyIds: ["body"],
  },
] as const satisfies ReadonlyArray<Category>

export const CATEGORY_LABELS: Readonly<Record<CategoryId, string>> = {
  images: "Images",
  pdf: "PDF",
  media: "Media",
  developer: "Developer",
  data: "Data",
  text: "Text",
  design: "Design",
  utilities: "Utilities",
  business: "Business",
  social: "Social",
  security: "Security",
  files: "Files",
  kitchen: "Kitchen",
  health: "Health",
}

/**
 * Labels for the pre-ADR-0005 drawers. The web app keeps showing drawer pages
 * until the Phase 2.4 catalog re-point, so this map keeps their vocabulary
 * separate from the new category labels.
 */
export const LEGACY_DRAWER_LABELS: Readonly<Record<LegacyDrawerId, string>> = {
  paperwork: "Paperwork",
  snapshots: "Snapshots",
  motion: "Sound & Motion",
  code: "Code & Data",
  words: "Words",
  studio: "Studio",
  ledger: "Ledger",
  desk: "Desk",
  signal: "Signal",
  everyday: "Everyday",
  kitchen: "Kitchen",
  body: "Body",
}

/**
 * Old drawer ids redirect to one new category. Keep this map in sync with
 * `Category.legacyIds`; the categories test asserts the two agree and that
 * every legacy drawer appears exactly once.
 */
export const LEGACY_CATEGORY_MAP: Readonly<Record<LegacyDrawerId, CategoryId>> = {
  paperwork: "pdf",
  snapshots: "images",
  motion: "media",
  code: "developer",
  words: "text",
  studio: "design",
  ledger: "business",
  desk: "files",
  signal: "security",
  everyday: "utilities",
  kitchen: "kitchen",
  body: "health",
}

export const isCategoryId = (value: string): value is CategoryId =>
  (CATEGORY_IDS as ReadonlyArray<string>).includes(value)
