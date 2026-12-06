import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  baseNameOf,
  catchFileInput,
  extensionOf,
  readWholeFile,
  relativePathOf,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"
import {
  ensureZipName,
  sanitizeFileName,
  sanitizeZipPath,
  uniqueZipPath,
  zipAtLevel,
  type ZipEntry,
} from "../_shared/zip.ts"

type BatchRenameValues = ValuesOf<typeof meta.fields>

/** The frozen pattern expansion, before the name is made ZIP-safe. */
export const renamedName = (
  fileName: string,
  pattern: string,
  index: number,
  padding: number,
): string => {
  const extension = extensionOf(fileName)
  const extensionToken = extension.startsWith(".") ? extension.slice(1) : extension
  const padded = String(index).padStart(padding, "0")
  let candidate = pattern
    .replaceAll("{name}", baseNameOf(fileName))
    .replaceAll("{index}", padded)
    .replaceAll("{ext}", extensionToken)
  if (!pattern.includes("{ext}") && extension.length > 0) candidate += extension
  return sanitizeFileName(candidate, `file-${padded}${extension}`)
}

/**
 * Keep the parent folder from a folder drop, and apply the pattern to the
 * file name. Loose files stay at the archive root.
 */
export const batchRenameEntryPath = (
  file: File,
  pattern: string,
  index: number,
  padding: number,
): string => {
  const source = relativePathOf(file).replaceAll("\\", "/")
  const slash = source.lastIndexOf("/")
  const parent = slash === -1 ? "" : sanitizeZipPath(source.slice(0, slash), "")
  const renamed = renamedName(file.name, pattern, index, padding)
  return parent.length === 0 ? renamed : `${parent}/${renamed}`
}

const batchRenameReport = (
  archiveName: string,
  pattern: string,
  start: number,
  padding: number,
  rows: ReadonlyArray<readonly [string, string, string]>,
  zipBytes: number,
): string =>
  [
    `Batch Rename · ${plural(rows.length, "file")}`,
    `Pattern: ${pattern} · start ${start} · width ${padding}`,
    "",
    ...rows.map(([from, to, size]) => `${from} → ${to}\t${size}`),
    "",
    `Output: ${archiveName} (${fmt.bytes(zipBytes)})`,
    "Collisions get a -2, -3 suffix. The originals are untouched.",
  ].join("\n")

const renameBatch = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: BatchRenameValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) fileInputError("Stage the files you want to rename.")
  const pattern = input.values.pattern
  const start = Math.max(1, Math.round(input.values.start))
  const padding = Math.min(8, Math.max(1, Math.round(input.values.padding)))
  const archiveName = ensureZipName(input.values.archiveName, "renamed.zip")
  const entries: Array<ZipEntry> = []
  const rows: Array<readonly [string, string, string]> = []
  const used = new Set<string>()

  for (const [position, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((position / input.files.length) * 70), `Renaming ${file.name}`)
    const index = start + position
    const path = uniqueZipPath(batchRenameEntryPath(file, pattern, index, padding), used)
    const bytes = await readWholeFile(file)
    entries.push({ name: path, bytes })
    rows.push([file.name, path, fmt.bytes(bytes.byteLength)])
  }

  abortIfNeeded(signal)
  progress(85, "Compressing renamed files")
  const zipped = await zipAtLevel(entries, 6)
  abortIfNeeded(signal)
  progress(100, "Done")
  return {
    blocks: [
      B.file(
        archiveName,
        "application/zip",
        new File([Uint8Array.from(zipped)], archiveName, { type: "application/zip" }),
      ),
      B.stats([
        ["Files", String(rows.length)],
        ["Pattern", pattern],
        ["Start", String(start)],
        ["Width", String(padding)],
        ["ZIP", fmt.bytes(zipped.byteLength)],
      ]),
      B.table(["Original", "Renamed", "Size"], rows),
    ],
    primaryText: batchRenameReport(archiveName, pattern, start, padding, rows, zipped.byteLength),
  }
}

/**
 * The parent folder comes from `webkitRelativePath`, which is only available
 * on the main thread. A 500-file cap keeps one rename request bounded.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not rename these files", async () =>
      renameBatch(input, ctx.progress, ctx.signal),
    ),
})
