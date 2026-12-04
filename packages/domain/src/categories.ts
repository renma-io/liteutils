import { Schema } from "effect"

/**
 * The twelve public catalog departments. Keep this list in sync with the
 * `categories` array in `@liteutils/tools-catalog/catalog.json`.
 */
export const CATEGORY_IDS = [
  "pdf",
  "image",
  "video",
  "audio",
  "developer",
  "data",
  "text",
  "design",
  "business",
  "student",
  "crypto",
  "utilities",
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
  pdf: "PDF",
  image: "Image",
  video: "Video",
  audio: "Audio",
  developer: "Developer",
  data: "Data",
  text: "Text",
  design: "Design",
  business: "Business",
  student: "Student",
  crypto: "Crypto",
  utilities: "Utilities",
}

export const isCategoryId = (value: string): value is CategoryId =>
  (CATEGORY_IDS as ReadonlyArray<string>).includes(value)
