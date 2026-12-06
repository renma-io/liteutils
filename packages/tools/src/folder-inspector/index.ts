import { B, defineJob, fmt } from "@liteutils/toolkit"
import { extensionOf, relativePathOf } from "../_shared/files.ts"
import { meta } from "./meta.ts"

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".ts": "application/typescript",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

interface FolderRow {
  readonly extension: string
  readonly mime: string
  files: number
  bytes: number
}

const cell = (value: string, width: number): string =>
  value.length <= width ? value.padEnd(width) : `${value.slice(0, Math.max(0, width - 1))}…`

const plural = (count: number, singular: string): string =>
  `${count} ${count === 1 ? singular : `${singular}s`}`

/** Counts names, types and relative paths only; file contents are never read. */
export default defineJob(meta, {
  runsIn: "main",
  run: async (input, ctx) => {
    const files = input.files
    if (files.length === 0) {
      return {
        primaryText: [
          "Folder Map needs a folder drop.",
          "Drop a folder onto the page, then run again. The browser reads its names locally.",
        ].join("\n"),
        blocks: [],
      }
    }
    const paths = files
      .map((file) => relativePathOf(file))
      .filter((path) => path.length > 0 && path.includes("/"))
    if (paths.length === 0) {
      return {
        primaryText: [
          "Folder Map needs a folder, not loose files.",
          "The staged files arrived without folder paths. Drop the whole folder onto the page so the browser can share its relative paths.",
          "Nothing was uploaded, and no file contents were read.",
        ].join("\n"),
        blocks: [],
      }
    }

    ctx.progress(20, "Reading names")
    const rows = new Map<string, FolderRow>()
    const roots = new Set<string>()
    const directories = new Set<string>()
    let totalBytes = 0
    let totalFiles = 0

    for (const file of files) {
      const relative = relativePathOf(file)
      if (relative.length > 0) {
        const parts = relative.split("/")
        const root = parts[0]
        if (root !== undefined && root.length > 0) roots.add(root)
        for (let index = 1; index < parts.length; index += 1) {
          directories.add(parts.slice(0, index).join("/"))
        }
      }
      const extension = extensionOf(file.name) || "(none)"
      const declaredMime = file.type.length > 0 ? file.type : undefined
      const mime =
        declaredMime === undefined || declaredMime === "application/octet-stream"
          ? (MIME_BY_EXTENSION[extension] ?? "application/octet-stream")
          : declaredMime
      const key = `${extension}\u0000${mime}`
      const row = rows.get(key)
      if (row === undefined) {
        rows.set(key, { extension, mime, files: 1, bytes: file.size })
      } else {
        row.files += 1
        row.bytes += file.size
      }
      totalFiles += 1
      totalBytes += file.size
    }

    const table = [...rows.values()].toSorted((left, right) => {
      if (input.values.sortBy === "size") {
        return right.bytes - left.bytes || left.extension.localeCompare(right.extension)
      }
      if (input.values.sortBy === "name") {
        return left.extension.localeCompare(right.extension) || left.mime.localeCompare(right.mime)
      }
      return right.files - left.files || left.extension.localeCompare(right.extension)
    })

    const extWidth = Math.max(9, Math.min(20, ...table.map((row) => row.extension.length)))
    const mimeWidth = Math.max(16, Math.min(34, ...table.map((row) => row.mime.length)))
    const rowLines = table.map((row) => {
      const share = totalBytes === 0 ? 0 : (row.bytes / totalBytes) * 100
      return `${cell(row.extension, extWidth)}  ${cell(row.mime, mimeWidth)}  ${String(
        row.files,
      ).padStart(5)}  ${fmt.bytes(row.bytes).padStart(9)}  ${`${share.toFixed(1)}%`.padStart(6)}`
    })

    const folderLabel =
      roots.size === 1 ? ([...roots][0] ?? "folder") : `${roots.size} folder roots`
    const text = [
      `Folder Map · ${folderLabel}`,
      `${plural(totalFiles, "file")} · ${plural(directories.size, "folder")} · ${fmt.bytes(
        totalBytes,
      )}`,
      "",
      `${cell("Extension", extWidth)}  ${cell("MIME", mimeWidth)}  ${"Files".padStart(
        5,
      )}  ${"Size".padStart(9)}  ${"Share".padStart(6)}`,
      `${"-".repeat(extWidth)}  ${"-".repeat(mimeWidth)}  ${"-".repeat(5)}  ${"-".repeat(
        9,
      )}  ${"-".repeat(6)}`,
      ...rowLines,
      "",
      "Counted from file names, types, and folder paths. No file contents were read.",
    ].join("\n")
    ctx.progress(100, "Done")
    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: "folder-map.txt" }),
        B.stats([
          ["Top folder", folderLabel],
          ["Files", String(totalFiles)],
          ["Folders", String(directories.size)],
          ["Size", fmt.bytes(totalBytes)],
          ["Types", String(table.length)],
        ]),
      ],
    }
  },
})
