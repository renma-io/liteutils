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

type DuplicateValues = ValuesOf<typeof meta.fields>

interface DuplicateGroup {
  readonly hash: string
  readonly size: number
  readonly names: string[]
}

const duplicateReport = (
  algorithm: string,
  checked: number,
  groups: ReadonlyArray<DuplicateGroup>,
  extraCopies: number,
  recoverable: number,
  failures: ReadonlyArray<string>,
): string =>
  [
    `Duplicate Hunt · ${algorithm}`,
    `${checked} files checked · names never compared`,
    "",
    ...(groups.length === 0
      ? [`No duplicate content found. All ${checked} readable files have unique hashes.`]
      : [
          `Found ${plural(groups.length, "duplicate group")} · ${plural(
            extraCopies,
            "extra copy",
            "extra copies",
          )} · ${fmt.bytes(recoverable)} recoverable.`,
          "",
          ...groups.flatMap((group, index) => [
            `Group ${index + 1} · ${group.hash.slice(0, 24)}… · ${fmt.bytes(group.size)} each`,
            ...group.names.map((name) => `  ${name}`),
            "",
          ]),
        ]),
    ...(failures.length > 0 ? ["", "Could not read:", ...failures.map((line) => `- ${line}`)] : []),
  ].join("\n")

const findDuplicates = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: DuplicateValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) fileInputError("Stage files to hunt for duplicate content.")
  const algorithm = hashAlgorithm(input.values.algorithm)
  const groups = new Map<string, DuplicateGroup>()
  const failures: Array<string> = []
  let checked = 0

  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 85), `Hashing ${file.name}`)
    try {
      const bytes = await readWholeFile(file)
      const hash = await digestHex(algorithm, bytes)
      const key = `${bytes.byteLength}:${hash}`
      const existing = groups.get(key)
      if (existing === undefined) {
        groups.set(key, { hash, size: bytes.byteLength, names: [file.name] })
      } else {
        existing.names.push(file.name)
      }
      checked += 1
    } catch (cause) {
      if (signal.aborted) throw cause
      failures.push(`${file.name}: ${messageOf(cause)}`)
    }
  }

  const duplicates = [...groups.values()]
    .filter((group) => group.names.length > 1)
    .toSorted(
      (left, right) => right.size * (right.names.length - 1) - left.size * (left.names.length - 1),
    )
  const extraCopies = duplicates.reduce((total, group) => total + group.names.length - 1, 0)
  const recoverable = duplicates.reduce(
    (total, group) => total + group.size * (group.names.length - 1),
    0,
  )
  const text = duplicateReport(algorithm, checked, duplicates, extraCopies, recoverable, failures)

  if (checked < 2) {
    const body =
      input.files.length < 2
        ? "Stage at least two files. One file cannot form a duplicate group."
        : "Not enough files could be read to compare."
    return {
      blocks: [B.notice("info", "Not enough files to compare", body)],
      primaryText: [
        `Duplicate Hunt · ${algorithm}`,
        body,
        ...(failures.length > 0
          ? ["", "Could not read:", ...failures.map((line) => `- ${line}`)]
          : []),
      ].join("\n"),
    }
  }

  if (duplicates.length === 0) {
    progress(100, "Done")
    return {
      blocks: [
        B.stats([
          ["Checked", String(checked)],
          ["Duplicate groups", "0"],
          ["Extra copies", "0"],
          ["Recoverable", "0 B"],
        ]),
        B.notice(
          "info",
          "No duplicate content",
          `All ${checked} readable files have unique hashes.`,
        ),
      ],
      primaryText: text,
    }
  }

  const blocks: Array<Block> = [
    B.stats([
      ["Checked", String(checked)],
      ["Duplicate groups", String(duplicates.length)],
      ["Extra copies", String(extraCopies)],
      ["Recoverable", fmt.bytes(recoverable)],
    ]),
    B.table(
      ["Group", "SHA", "Size", "Files"],
      duplicates.map((group, index) => [
        String(index + 1),
        group.hash.slice(0, 24),
        fmt.bytes(group.size),
        group.names.join("\n"),
      ]),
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
  progress(100, "Done")
  return { blocks, primaryText: text }
}

/**
 * Hashing is pure Web Crypto work, so the pooled worker runs it. One bad file
 * is isolated and listed; the rest of the batch still reports.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not compare these files", async () =>
      findDuplicates(input, ctx.progress, ctx.signal),
    ),
})
