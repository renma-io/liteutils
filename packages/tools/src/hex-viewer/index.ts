import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchFileInput,
  hexBytes,
  readHead,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"

type HexValues = ValuesOf<typeof meta.fields>

interface SearchPattern {
  readonly bytes: Uint8Array
  readonly mode: "text" | "hex"
}

/** Plain text, `0x4B`, or a spaced/dashed hex byte sequence. */
export const parseSearchPattern = (value: string): SearchPattern | undefined => {
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined
  if (/^0x[0-9a-f]{2}$/i.test(trimmed)) {
    return { bytes: Uint8Array.of(Number.parseInt(trimmed.slice(2), 16)), mode: "hex" }
  }
  if (/^[0-9a-f]{2}(?:[\s:_-]+[0-9a-f]{2})+$/i.test(trimmed)) {
    const parts = trimmed.split(/[\s:_-]+/)
    return {
      bytes: Uint8Array.from(parts, (part) => Number.parseInt(part, 16)),
      mode: "hex",
    }
  }
  return { bytes: new TextEncoder().encode(trimmed), mode: "text" }
}

export const findOccurrences = (
  haystack: Uint8Array,
  needle: Uint8Array,
): ReadonlyArray<number> => {
  if (needle.length === 0 || needle.length > haystack.length) return []
  const matches: Array<number> = []
  for (let offset = 0; offset <= haystack.length - needle.length; offset += 1) {
    let matched = true
    for (let index = 0; index < needle.length; index += 1) {
      if (haystack[offset + index] !== needle[index]) {
        matched = false
        break
      }
    }
    if (matched) {
      matches.push(offset)
      if (matches.length >= 50) break
    }
  }
  return matches
}

export const hexDumpRows = (
  head: Uint8Array,
  displayLength: number,
  matches: ReadonlyArray<number>,
  patternLength: number,
): ReadonlyArray<string> => {
  const rows: Array<string> = []
  for (let offset = 0; offset < displayLength; offset += 16) {
    const row = head.subarray(offset, Math.min(offset + 16, head.length))
    const hex = Array.from({ length: 16 }, (_, index) =>
      (row[index] ?? 0).toString(16).padStart(2, "0"),
    )
    const hexText = `${hex.slice(0, 8).join(" ")}  ${hex.slice(8).join(" ")}`
    const ascii = Array.from(row, (byte) =>
      byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : ".",
    )
      .join("")
      .padEnd(16)
    const isMatchRow = matches.some(
      (match) => match < offset + 16 && match + patternLength > offset,
    )
    rows.push(
      `${offset.toString(16).padStart(8, "0")}  ${hexText}  |${ascii}|${
        isMatchRow ? "  ← match" : ""
      }`,
    )
  }
  return rows
}

const viewHex = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: HexValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file =
    input.files[0] ?? fileInputError("Stage a file to look at its bytes.")
  abortIfNeeded(signal)
  progress(20, "Reading first 4 KB")
  const head = await readHead(file, 4096)
  const requested = Math.min(4096, Math.max(16, Math.round(input.values.bytes)))
  const pattern = parseSearchPattern(input.values.search)
  const matches = pattern === undefined ? [] : findOccurrences(head, pattern.bytes)
  const lastMatch = matches.at(-1) ?? -1
  const displayLength = Math.min(
    head.length,
    Math.max(requested, lastMatch === -1 ? 0 : lastMatch + (pattern?.bytes.length ?? 0)),
  )
  const rows = hexDumpRows(head, displayLength, matches, pattern?.bytes.length ?? 0)

  const searchBlock: Array<string> =
    pattern === undefined
      ? []
      : matches.length === 0
        ? [
            `Search "${input.values.search}" (${pattern.mode}): no matches in the first 4 KB.`,
          ]
        : [
            `Search "${input.values.search}" (${pattern.mode}, ${
              pattern.bytes.length
            } bytes): ${plural(matches.length, "match", "matches")}`,
            ...matches.map(
              (match) =>
                `  0x${match.toString(16).padStart(8, "0")} (${match})  ${hexBytes(
                  head.subarray(match, match + 12),
                )}`,
            ),
          ]

  const stats = B.stats([
    ["File", file.name],
    ["Size", fmt.bytes(file.size)],
    ["Shown", `${fmt.bytes(displayLength)} of ${fmt.bytes(Math.min(file.size, 4096))}`],
    ["Matches", pattern === undefined ? "—" : String(matches.length)],
  ])
  const blocks: Array<Block> = [stats]
  if (rows.length > 0) blocks.push(B.code("text", rows.join("\n")))
  if (matches.length > 0) {
    blocks.push(
      B.table(
        ["Offset", "Decimal", "Bytes"],
        matches.map((match) => [
          `0x${match.toString(16).padStart(8, "0")}`,
          String(match),
          hexBytes(head.subarray(match, match + 12)),
        ]),
      ),
    )
  } else if (pattern !== undefined) {
    blocks.push(
      B.notice(
        "info",
        "No matches",
        `"${input.values.search}" does not occur in the first 4 KB.`,
      ),
    )
  }
  progress(100, "Done")
  return {
    blocks,
    primaryText: [
      `Hex Peek · ${file.name}`,
      `Size: ${fmt.bytes(file.size)} · showing ${fmt.bytes(displayLength)} of the first ${fmt.bytes(
        Math.min(file.size, 4096),
      )}`,
      ...(searchBlock.length > 0 ? ["", ...searchBlock] : []),
      "",
      "offset    bytes 0–7           bytes 8–15        ascii",
      ...rows,
      "",
      file.size > 4096
        ? "Read-only preview: the dump never reads past 4 KB."
        : "Whole file shown.",
    ].join("\n"),
  }
}

/** The dump is pure byte work, so the pooled worker reads only the first 4 KB. */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => {
    const head = await readHead(file, 8)
    return [{ label: "First bytes", value: hexBytes(head) || "(empty file)" }]
  },
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not read this file", async () =>
      viewHex(input, ctx.progress, ctx.signal),
    ),
})
