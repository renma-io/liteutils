/**
 * The app-wide file drop belongs to the shell. A job page is the only host
 * that needs the actual File values, so the shell forwards a drop here
 * instead of staging it into the route model. The detail is validated at both
 * ends because a CustomEvent is an untyped DOM boundary.
 */
export const JOB_FILES_EVENT = "liteutils:job-files"

export interface JobFilesEventDetail {
  readonly slug: string
  readonly files: ReadonlyArray<File>
}

export const isJobFilesEventDetail = (value: unknown): value is JobFilesEventDetail => {
  if (typeof value !== "object" || value === null) return false
  if (!("slug" in value) || typeof value.slug !== "string") return false
  if (!("files" in value) || !Array.isArray(value.files)) return false
  return value.files.every((file) => file instanceof File)
}
