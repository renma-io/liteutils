import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { catchFileInput, readWholeFile, relativePathOf } from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"
import {
  ensureZipName,
  sanitizeZipPath,
  uniqueZipPath,
  zipAtLevel,
  type ZipEntry,
} from "../_shared/zip.ts"

type ZipCreateValues = ValuesOf<typeof meta.fields>

/** The frozen archive-name rule: one `.zip` suffix, sanitized. */
export const zipCreateArchiveName = (value: string): string => ensureZipName(value, "archive.zip")

/** Preserve a folder drop's relative path; loose files use their name. */
export const zipCreateEntryPath = (file: File): string => {
  const relative = relativePathOf(file)
  return sanitizeZipPath(relative.length > 0 ? relative : file.name)
}

const zipCreateReport = (
  archiveName: string,
  rawBytes: number,
  zipBytes: number,
  rows: ReadonlyArray<readonly [string, string]>,
): string => {
  const saved = rawBytes - zipBytes
  const ratio = rawBytes === 0 ? 0 : (saved / rawBytes) * 100
  return [
    `Zip Box · ${plural(rows.length, "file")}`,
    `Archive: ${archiveName}`,
    `Raw: ${fmt.bytes(rawBytes)} → ZIP: ${fmt.bytes(zipBytes)} (${ratio.toFixed(1)}% saved)`,
    "",
    ...rows.map(([path, size]) => `${path}\t${size}`),
    "",
    "Deflated where it helped. Nothing left the browser.",
  ].join("\n")
}

const createZip = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ZipCreateValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) fileInputError("Stage at least one file to bundle.")
  const archiveName = zipCreateArchiveName(input.values.archiveName)
  const level = Number.parseInt(input.values.level, 10)
  const used = new Set<string>()
  const entries: Array<ZipEntry> = []
  const rows: Array<readonly [string, string]> = []
  let rawBytes = 0

  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 65), `Reading ${file.name}`)
    const bytes = await readWholeFile(file)
    const path = uniqueZipPath(zipCreateEntryPath(file), used)
    entries.push({ name: path, bytes })
    rawBytes += bytes.byteLength
    rows.push([path, fmt.bytes(bytes.byteLength)])
  }

  abortIfNeeded(signal)
  progress(85, "Compressing ZIP")
  const zipped = await zipAtLevel(entries, Number.isFinite(level) ? level : 6)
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
        ["Raw", fmt.bytes(rawBytes)],
        ["ZIP", fmt.bytes(zipped.byteLength)],
        [
          "Saved",
          rawBytes === 0
            ? "0%"
            : `${(((rawBytes - zipped.byteLength) / rawBytes) * 100).toFixed(1)}%`,
        ],
      ]),
      B.table(["Entry", "Size"], rows),
    ],
    primaryText: zipCreateReport(archiveName, rawBytes, zipped.byteLength, rows),
  }
}

/**
 * Folder drops expose `webkitRelativePath` only on the main thread; a worker
 * receives a cloned File without it. The 500-file cap keeps a single main
 * thread request bounded.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not create this ZIP", async () =>
      createZip(input, ctx.progress, ctx.signal),
    ),
})
