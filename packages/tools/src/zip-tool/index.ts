import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  baseNameOf,
  catchFileInput,
  isZipSignature,
  readWholeFile,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"
import {
  ensureZipName,
  inspectZip,
  readZipEntries,
  sanitizeZipPath,
  uniqueZipPath,
  zipAtLevel,
  type ZipInspectEntry,
} from "../_shared/zip.ts"

type ZipToolValues = ValuesOf<typeof meta.fields>

interface EntryRule {
  readonly pattern: string
  readonly include: boolean
}

interface EntrySelection {
  readonly includeAll: boolean
  readonly rules: ReadonlyArray<EntryRule>
}

/** Max rows in the receipt; the selection itself still covers every entry. */
const LISTING_LIMIT = 1000

/** The frozen `Entries` grammar: checkboxes, +/-, bare paths, or `all`. */
export const parseEntrySelection = (text: string): EntrySelection => {
  if (text.trim().toLowerCase() === "all") return { includeAll: true, rules: [] }
  const rules: Array<EntryRule> = []
  let sawCheckbox = false
  let sawPositive = false

  for (const rawLine of text.split(/\r?\n/)) {
    let line = (rawLine.split("\t")[0] ?? "").trim()
    if (line.length === 0 || line.startsWith("#")) continue

    let include = true
    const checkbox = /^\[([ xX])\]\s*(.*)$/.exec(line)
    if (checkbox !== null) {
      sawCheckbox = true
      include = (checkbox[1] ?? "").toLowerCase() === "x"
      line = (checkbox[2] ?? "").trim()
    } else if (line.startsWith("+ ")) {
      sawPositive = true
      line = line.slice(2).trim()
    } else if (line.startsWith("- ")) {
      include = false
      line = line.slice(2).trim()
    } else {
      sawPositive = true
    }

    if (line.length > 0) {
      rules.push({ pattern: line, include })
      if (include) sawPositive = true
    }
  }

  return { includeAll: !sawCheckbox && !sawPositive, rules }
}

const wildcardMatch = (pattern: string, value: string): boolean => {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".")
  return new RegExp(`^${escaped}$`).test(value)
}

export const matchesEntryPattern = (pattern: string, path: string): boolean => {
  const normalized = pattern.replaceAll("\\", "/")
  if (wildcardMatch(normalized, path)) return true
  if (normalized.includes("/")) return false
  const name = path.slice(path.lastIndexOf("/") + 1)
  return wildcardMatch(normalized, name)
}

export const isEntrySelected = (path: string, selection: EntrySelection): boolean => {
  let selected = selection.includeAll
  for (const rule of selection.rules) {
    if (matchesEntryPattern(rule.pattern, path)) selected = rule.include
  }
  return selected
}

const foldersOf = (entries: ReadonlyArray<ZipInspectEntry>): number => {
  const folders = new Set<string>()
  for (const entry of entries) {
    const parts = entry.name.split("/")
    for (let index = 1; index < parts.length; index += 1) {
      folders.add(parts.slice(0, index).join("/"))
    }
  }
  return folders.size
}

/** The frozen selected-archive name: the source stem plus `-selected.zip`. */
export const zipToolOutputName = (source: string): string =>
  ensureZipName(`${baseNameOf(source)}-selected.zip`, "selected-files.zip")

const extractZip = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ZipToolValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const archive =
    input.files[0] ?? fileInputError("Stage a ZIP archive to open.")
  abortIfNeeded(signal)
  progress(10, "Reading archive")
  const bytes = await readWholeFile(archive)
  if (!isZipSignature(bytes)) {
    fileInputError(`${archive.name} does not have a ZIP signature. Stage a real .zip archive.`)
  }

  const inspected = await inspectZip(bytes)
  const entries = inspected
    .filter((entry) => !entry.name.endsWith("/"))
    .toSorted((left, right) => left.name.localeCompare(right.name))
  if (entries.length === 0) {
    return {
      blocks: [B.notice("info", "The archive is empty", `${archive.name} contains no files.`)],
      primaryText: `${archive.name} is a valid ZIP but contains no files to extract.`,
    }
  }

  abortIfNeeded(signal)
  const selection = parseEntrySelection(input.values.entries)
  const selected = entries.filter((entry) => isEntrySelected(entry.name, selection))
  const folders = foldersOf(entries)
  const totalBytes = entries.reduce((total, entry) => total + entry.size, 0)
  const pathWidth = Math.min(64, Math.max(...entries.map((entry) => entry.name.length)))
  const listed = entries.slice(0, LISTING_LIMIT)
  const listing = listed.map((entry) => {
    const mark = isEntrySelected(entry.name, selection) ? "x" : " "
    return `[${mark}] ${entry.name.padEnd(pathWidth)}\t${fmt.bytes(entry.size)}`
  })
  if (entries.length > listed.length) {
    listing.push(`… ${entries.length - listed.length} more entries are not shown.`)
  }

  const header = [
    `Zip Open · ${archive.name}`,
    `${plural(entries.length, "file")} · ${plural(folders, "folder")} · ${fmt.bytes(totalBytes)}`,
    selection.rules.length === 0
      ? "Selection: every entry."
      : `Selection: ${plural(selected.length, "entry", "entries")} matched by the Entries field.`,
    "",
    ...listing,
  ]

  if (selected.length === 0) {
    return {
      blocks: [
        B.notice(
          "info",
          "No entries matched",
          "Paste a path from the receipt into Entries, or clear the field to take everything.",
        ),
      ],
      primaryText: [
        ...header,
        "",
        "No entries matched. Paste a path above into Entries, or clear the field to take everything.",
        "No ZIP was created.",
      ].join("\n"),
    }
  }

  abortIfNeeded(signal)
  progress(55, "Reading selected entries")
  const selectedPaths = new Set(selected.map((entry) => entry.name))
  const data = await readZipEntries(bytes, { include: (entry) => selectedPaths.has(entry.name) })
  const outputEntries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
  const used = new Set<string>()
  for (const entry of selected) {
    const value = data[entry.name]
    if (value === undefined) continue
    outputEntries.push({ name: uniqueZipPath(sanitizeZipPath(entry.name), used), bytes: value })
  }

  abortIfNeeded(signal)
  progress(85, "Writing selected ZIP")
  const zipped = await zipAtLevel(outputEntries, 6)
  abortIfNeeded(signal)
  const outputName = zipToolOutputName(archive.name)
  const outputFile = new File([Uint8Array.from(zipped)], outputName, { type: "application/zip" })
  const listedRows = listed.map((entry) => [
    isEntrySelected(entry.name, selection) ? "Selected" : "—",
    entry.name,
    fmt.bytes(entry.size),
  ])
  progress(100, "Done")
  return {
    blocks: [
      B.file(outputName, "application/zip", outputFile),
      B.stats([
        ["Archive", archive.name],
        ["Files", String(entries.length)],
        ["Folders", String(folders)],
        ["Selected", `${selected.length} of ${entries.length}`],
        ["ZIP", fmt.bytes(zipped.byteLength)],
      ]),
      B.table(["Use", "Entry", "Size"], listedRows),
    ],
    primaryText: [
      ...header,
      "",
      `Selected ${selected.length} of ${entries.length} entries → ${outputName} (${fmt.bytes(
        zipped.byteLength,
      )}).`,
      "Copy any [x] line into Entries to change the next extraction.",
    ].join("\n"),
  }
}

/**
 * Reading and re-zipping is pure byte work, so the pooled worker handles it.
 * Only the selected entries are decompressed, after a central-directory check
 * refuses archives that expand past the shared safety caps.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not open this ZIP", async () =>
      extractZip(input, ctx.progress, ctx.signal),
    ),
})
