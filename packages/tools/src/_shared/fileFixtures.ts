import type { JobContext } from "@liteutils/toolkit"
import { zipAtLevel, type ZipEntry } from "./zip.ts"

/** Test-only builders for the Desk file jobs. */
export const context = (): JobContext => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

export const textFile = (name = "notes.txt", text = "Liteutils"): File =>
  new File([text], name, { type: "text/plain" })

export const bytesFile = (
  name: string,
  bytes: Uint8Array,
  type = "application/octet-stream",
): File => new File([Uint8Array.from(bytes)], name, { type })

export const zipFile = async (
  name: string,
  entries: ReadonlyArray<ZipEntry>,
  level = 6,
): Promise<File> =>
  new File([Uint8Array.from(await zipAtLevel(entries, level))], name, {
    type: "application/zip",
  })

export const withRelativePath = (file: File, path: string): File => {
  Object.defineProperty(file, "webkitRelativePath", {
    value: path,
    configurable: true,
  })
  return file
}
