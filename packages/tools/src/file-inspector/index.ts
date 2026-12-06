import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchFileInput,
  detectType,
  EXPECTED_MIME_BY_EXTENSION,
  extensionOf,
  hexBytes,
  readHead,
  UNKNOWN_TYPE,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"

type FileInspectorValues = ValuesOf<typeof meta.fields>

const MODE_INSPECT = "inspect"

const modifiedLabel = (file: File): string =>
  Number.isFinite(file.lastModified) && file.lastModified > 0
    ? new Date(file.lastModified).toISOString()
    : "Not provided by the browser"

const mismatchOf = (extension: string, mime: string): string | undefined => {
  const expected = EXPECTED_MIME_BY_EXTENSION[extension]
  return expected !== undefined && expected !== mime ? expected : undefined
}

const inspectOne = async (file: File): Promise<Result> => {
  const head = await readHead(file, 32)
  const detected = detectType(head)
  const extension = extensionOf(file.name) || "(none)"
  const mime =
    file.type.length > 0 && file.type !== "application/octet-stream" ? file.type : detected.mime
  const expected = mismatchOf(extension, detected.mime)
  const warning =
    expected !== undefined && detected !== UNKNOWN_TYPE
      ? `Warning: the extension ${extension} usually means ${expected}, but the bytes say ${detected.mime}.`
      : undefined
  const blocks: Array<Block> = [
    B.stats([
      ["File", file.name],
      ["Type", detected.label],
      ["MIME", mime],
      ["Extension", extension],
      ["Size", `${fmt.bytes(file.size)} (${file.size.toLocaleString("en-US")} bytes)`],
      ["Last modified", modifiedLabel(file)],
    ]),
  ]
  if (head.length > 0) {
    blocks.push(B.code("text", `0x0000  ${hexBytes(head)}`))
  }
  if (warning !== undefined) {
    blocks.push(B.notice("warn", "Extension mismatch", warning))
  }
  return {
    blocks,
    primaryText: [
      `File Peek · ${file.name}`,
      `Type: ${detected.label}`,
      `MIME: ${mime}`,
      `Extension: ${extension}`,
      `Size: ${fmt.bytes(file.size)} (${file.size.toLocaleString("en-US")} bytes)`,
      `Last modified: ${modifiedLabel(file)}`,
      "",
      `Magic bytes (first ${head.length}):`,
      `  0x0000  ${hexBytes(head)}`,
      ...(warning === undefined ? [] : [warning]),
      "",
      "The type is read from the signature, not the file name.",
    ].join("\n"),
  }
}

const inspectMany = async (files: ReadonlyArray<File>): Promise<Result> => {
  const rows: Array<readonly [string, string, string, string]> = []
  const textRows: Array<string> = []
  for (const [index, file] of files.entries()) {
    const head = await readHead(file, 64)
    const detected = detectType(head)
    const extension = extensionOf(file.name)
    const expected = mismatchOf(extension, detected.mime)
    const note =
      expected !== undefined && detected !== UNKNOWN_TYPE
        ? `   Note: ${extension} points at ${expected}. The content wins.`
        : undefined
    rows.push([file.name, detected.label, detected.mime, hexBytes(head, 12) || "(empty file)"])
    textRows.push(
      `${index + 1}. ${file.name}`,
      `   Type: ${detected.label}`,
      `   MIME: ${detected.mime}`,
      `   Magic: ${hexBytes(head, 12) || "(empty file)"}`,
      ...(note === undefined ? [] : [note]),
    )
  }
  return {
    blocks: [
      B.stats([
        ["Files", String(files.length)],
        ["Detector", "Content signatures"],
        ["Extensions", "Mismatch notes only"],
      ]),
      B.table(["File", "Type", "MIME", "Magic"], rows),
    ],
    primaryText: [
      "Type Sniff · content only",
      `${plural(files.length, "file")} checked`,
      "",
      ...textRows,
      "",
      "Extensions are shown only to point out a mismatch. Detection uses magic bytes.",
    ].join("\n"),
  }
}

const inspectFiles = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: FileInspectorValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) fileInputError("Stage a file to inspect.")
  abortIfNeeded(signal)
  progress(20, "Reading signatures")
  if (input.values.mode === MODE_INSPECT) {
    const file = input.files[0] ?? fileInputError("Stage a file to inspect.")
    const result = await inspectOne(file)
    const extras = input.files.length - 1
    if (extras > 0) {
      const note = B.notice(
        "info",
        `${plural(extras, "extra file")} ignored`,
        "File Inspector reads one file. Switch to File Type Detector to list several at once.",
      )
      const blocks: Array<Block> = [...result.blocks, note]
      return {
        blocks,
        primaryText: `${result.primaryText ?? ""}\n\nIgnoring ${plural(extras, "extra file")} on the desk.`,
      }
    }
    return result
  }
  const result = await inspectMany(input.files)
  progress(100, "Done")
  return result
}

/**
 * Only the first 64 bytes of each file are read, so the pooled worker can
 * identify a batch without loading the full contents.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => {
    const head = await readHead(file, 64)
    return [{ label: "Signature", value: detectType(head).label }]
  },
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not inspect this file", async () =>
      inspectFiles(input, ctx.progress, ctx.signal),
    ),
})
