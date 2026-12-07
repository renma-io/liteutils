/**
 * The shell's FileDrop runs above every route, so a recipe run page cannot see
 * the dropped `File` values itself. The same pattern the job host uses: the
 * App hands the real bytes to this event and the page stages them.
 */
export const RECIPE_FILES_EVENT = "liteutils:recipe-files"

export interface RecipeFilesEventDetail {
  readonly id: string
  readonly files: ReadonlyArray<File>
}

export const isRecipeFilesEventDetail = (value: unknown): value is RecipeFilesEventDetail => {
  if (typeof value !== "object" || value === null) return false
  if (!("id" in value) || !("files" in value)) return false
  const detail = value as { readonly id?: unknown; readonly files?: unknown }
  return (
    typeof detail.id === "string" &&
    Array.isArray(detail.files) &&
    detail.files.every((file) => file instanceof File)
  )
}
