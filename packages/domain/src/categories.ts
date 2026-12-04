import { Schema } from "effect"

/**
 * The twelve public drawers. Keep this list in sync with the `categories`
 * array in `@liteutils/tools-catalog/catalog.json`.
 *
 * The drawer name is the navigation label; the tagline is the one-line
 * promise. The order here is the order on the home desk.
 */
export const CATEGORY_IDS = [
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

export const CategoryId = Schema.Literals(CATEGORY_IDS)
export type CategoryId = typeof CategoryId.Type

export const Category = Schema.Struct({
  id: CategoryId,
  name: Schema.String,
  tagline: Schema.String,
  description: Schema.String,
  accent: Schema.String,
  icon: Schema.String,
})
export type Category = typeof Category.Type

export const CATEGORY_LABELS: Readonly<Record<CategoryId, string>> = {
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
 * Old category ids stay valid at the migration boundary so bookmarked URLs
 * keep working. `_redirects` and the legacy route use this map.
 */
export const LEGACY_CATEGORY_MAP: Readonly<Record<string, CategoryId>> = {
  pdf: "paperwork",
  image: "snapshots",
  video: "motion",
  audio: "motion",
  developer: "code",
  data: "code",
  text: "words",
  design: "studio",
  business: "ledger",
  files: "desk",
  crypto: "signal",
  utilities: "everyday",
  student: "words",
  social: "snapshots",
  kitchen: "kitchen",
  health: "body",
}

export const isCategoryId = (value: string): value is CategoryId =>
  (CATEGORY_IDS as ReadonlyArray<string>).includes(value)
