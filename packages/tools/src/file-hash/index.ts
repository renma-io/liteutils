import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchFileInput,
  digestHex,
  hashAlgorithm,
  messageOf,
  readWholeFile,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"

type FileHashValues = ValuesOf<typeof meta.fields>

interface HashRow {
  readonly name: string
  readonly size: string
  readonly hash: string
}

const hashReport = (
  algorithm: string,
  rows: ReadonlyArray<HashRow>,
  failures: ReadonlyArray<string>,
): string =>
  [
    `Checksum · ${algorithm}`,
    `${plural(rows.length, "file")} · hex output`,
    "",
    ...rows.flatMap((row) => [`${row.name} · ${row.size}`, row.hash, ""]),
    ...(failures.length > 0 ? ["Could not read:", ...failures.map((line) => `- ${line}`)] : []),
    "Compare the full hex string with the published checksum.",
  ].join("\n")

const hashFiles = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: FileHashValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) fileInputError("Stage files to hash.")
  const algorithm = hashAlgorithm(input.values.algorithm)
  const rows: Array<HashRow> = []
  const failures: Array<string> = []

  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 85), `Hashing ${file.name}`)
    try {
      const bytes = await readWholeFile(file)
      const hash = await digestHex(algorithm, bytes)
      rows.push({
        name: file.name,
        size: fmt.bytes(file.size),
        hash: input.values.uppercase ? hash.toUpperCase() : hash,
      })
    } catch (cause) {
      if (signal.aborted) throw cause
      failures.push(`${file.name}: ${messageOf(cause)}`)
    }
  }

  progress(100, "Done")
  const blocks: Array<Block> = [
    B.stats([
      ["Algorithm", algorithm],
      ["Files", String(rows.length)],
      ["Output", input.values.uppercase ? "Uppercase hex" : "Lowercase hex"],
    ]),
    B.table(
      ["File", "Size", "Hash"],
      rows.map((row) => [row.name, row.size, row.hash]),
    ),
  ]
  if (failures.length > 0) {
    blocks.push(
      B.notice(
        "warn",
        `${failures.length} ${failures.length === 1 ? "file was" : "files were"} skipped`,
        failures.join("\n"),
      ),
    )
  }
  return { blocks, primaryText: hashReport(algorithm, rows, failures) }
}

/**
 * Web Crypto supplies every supported digest, so the pooled worker can hash
 * files without touching the page.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not hash these files", async () =>
      hashFiles(input, ctx.progress, ctx.signal),
    ),
})
