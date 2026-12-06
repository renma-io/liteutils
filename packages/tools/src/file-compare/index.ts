import { B, defineJob, fmt, type Result } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchFileInput,
  digestHex,
  hexBytes,
  readWholeFile,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"

interface ByteComparison {
  readonly identical: boolean
  readonly firstDifference: number
}

/** The exact byte comparison the frozen page used. */
export const compareBytes = (left: Uint8Array, right: Uint8Array): ByteComparison => {
  const sharedLength = Math.min(left.byteLength, right.byteLength)
  let firstDifference = -1
  for (let offset = 0; offset < sharedLength; offset += 1) {
    if (left[offset] !== right[offset]) {
      firstDifference = offset
      break
    }
  }
  return {
    identical: left.byteLength === right.byteLength && firstDifference === -1,
    firstDifference,
  }
}

const compareContext = (bytes: Uint8Array, offset: number): string => {
  if (offset >= bytes.length) return "(end of file)"
  return `@0x${offset.toString(16).padStart(4, "0")} ${hexBytes(bytes.subarray(offset, offset + 8))}`
}

const pickTwoFiles = (files: ReadonlyArray<File>): readonly [File, File] => {
  const left = files[0]
  const right = files[1]
  if (left === undefined || right === undefined) {
    return fileInputError("File Match needs two files. Stage a second file and run again.")
  }
  return [left, right]
}

const compareFiles = async (
  input: { readonly files: ReadonlyArray<File> },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) {
    fileInputError("Stage two files to compare.")
  }
  const [leftFile, rightFile] = pickTwoFiles(input.files)
  abortIfNeeded(signal)
  progress(15, "Reading files")
  const [left, right] = await Promise.all([readWholeFile(leftFile), readWholeFile(rightFile)])
  abortIfNeeded(signal)
  progress(55, "Hashing files")
  const [leftHash, rightHash] = await Promise.all([
    digestHex("SHA-256", left),
    digestHex("SHA-256", right),
  ])
  const comparison = compareBytes(left, right)
  const differenceAt = comparison.firstDifference === -1
    ? Math.min(left.byteLength, right.byteLength)
    : comparison.firstDifference
  const extras = input.files.length - 2
  const header = [
    "File Match · SHA-256",
    `Left: ${leftFile.name} · ${fmt.bytes(left.byteLength)}`,
    `Right: ${rightFile.name} · ${fmt.bytes(right.byteLength)}`,
    ...(extras > 0 ? [`Ignoring ${plural(extras, "extra file")} on the desk.`] : []),
    "",
  ]

  if (comparison.identical) {
    progress(100, "Done")
    return {
      blocks: [
        B.stats([
          { label: "Verdict", value: "Identical", tone: "good" },
          ["Left", `${leftFile.name} · ${fmt.bytes(left.byteLength)}`],
          ["Right", `${rightFile.name} · ${fmt.bytes(right.byteLength)}`],
          ["SHA-256", leftHash],
        ]),
      ],
      primaryText: [
        ...header,
        "Identical: yes. Both files are byte-for-byte the same.",
        `SHA-256: ${leftHash}`,
        "",
        "The hash matches and every byte matches. Names and timestamps are ignored.",
      ].join("\n"),
    }
  }

  const shorterName = left.byteLength < right.byteLength ? leftFile.name : rightFile.name
  const longerName = left.byteLength < right.byteLength ? rightFile.name : leftFile.name
  const longerBytes = Math.abs(left.byteLength - right.byteLength)
  const reason =
    comparison.firstDifference === -1
      ? `The shared prefix matches, then ${shorterName} ends. ${longerName} has ${longerBytes} more byte${
          longerBytes === 1 ? "" : "s"
        }.`
      : `Byte ${differenceAt} (0x${differenceAt.toString(16)}) differs: left 0x${(
          left[differenceAt] ?? 0
        )
          .toString(16)
          .padStart(2, "0")}, right 0x${(right[differenceAt] ?? 0)
          .toString(16)
          .padStart(2, "0")}.`
  progress(100, "Done")
  return {
    blocks: [
      B.stats([
        { label: "Verdict", value: "Different", tone: "bad" },
        ["First difference", `byte ${differenceAt} (0x${differenceAt.toString(16)})`],
        ["Left", `${leftFile.name} · ${fmt.bytes(left.byteLength)}`],
        ["Right", `${rightFile.name} · ${fmt.bytes(right.byteLength)}`],
      ]),
      B.code(
        "text",
        [
          `SHA-256 left:  ${leftHash}`,
          `SHA-256 right: ${rightHash}`,
          `left  ${compareContext(left, differenceAt)}`,
          `right ${compareContext(right, differenceAt)}`,
        ].join("\n"),
      ),
    ],
    primaryText: [
      ...header,
      `Identical: no. First difference at byte ${differenceAt} (0x${differenceAt.toString(16)}).`,
      reason,
      `  ${leftFile.name} ${compareContext(left, differenceAt)}`,
      `  ${rightFile.name} ${compareContext(right, differenceAt)}`,
      "",
      `SHA-256 left:  ${leftHash}`,
      `SHA-256 right: ${rightHash}`,
    ].join("\n"),
  }
}

/** Web Crypto hashing and byte comparison are worker-safe. */
export default defineJob(meta, {
  runsIn: "worker",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not compare these files", async () =>
      compareFiles(input, ctx.progress, ctx.signal),
    ),
})
