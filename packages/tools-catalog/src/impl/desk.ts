import type { ToolModule } from "../index.ts"
import {
  baseName,
  clamp,
  defineTool,
  fail,
  fileExtension,
  formatBytes,
  makeFile,
  optionBoolean,
  optionNumber,
  optionString,
  requireFile,
  requireFiles,
} from "./core.ts"

/* -------------------------------------------------------------------------- */
/* Shared local-file helpers                                                   */
/* -------------------------------------------------------------------------- */

type OwnedBytes = Uint8Array<ArrayBuffer>

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The file could not be read."

const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${count === 1 ? singular : pluralForm}`

const readWholeFile = async (file: File): Promise<OwnedBytes> =>
  new Uint8Array(await file.arrayBuffer())

const readHead = async (file: File, length: number): Promise<OwnedBytes> =>
  new Uint8Array(await file.slice(0, length).arrayBuffer())

const relativePathOf = (file: File): string => {
  const value: unknown = file.webkitRelativePath
  return typeof value === "string" ? value : ""
}

const hexBytes = (bytes: Uint8Array, limit = bytes.length): string =>
  [...bytes.subarray(0, Math.min(limit, bytes.length))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join(" ")

const digestHex = async (
  algorithm: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512",
  bytes: OwnedBytes,
): Promise<string> => {
  const digest = await crypto.subtle.digest(algorithm, bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

const hashAlgorithm = (value: string): "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512" =>
  value === "SHA-1" || value === "SHA-384" || value === "SHA-512" ? value : "SHA-256"

const asciiAt = (bytes: Uint8Array, offset: number, length: number): string => {
  let value = ""
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return value
}

const hasSignature = (
  bytes: Uint8Array,
  offset: number,
  signature: ReadonlyArray<number>,
): boolean => signature.every((value, index) => (bytes[offset + index] ?? -1) === value)

const isZipBytes = (bytes: Uint8Array): boolean =>
  hasSignature(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) ||
  hasSignature(bytes, 0, [0x50, 0x4b, 0x05, 0x06]) ||
  hasSignature(bytes, 0, [0x50, 0x4b, 0x07, 0x08])

interface DetectedType {
  readonly label: string
  readonly mime: string
}

const UNKNOWN_TYPE: DetectedType = {
  label: "Unknown",
  mime: "application/octet-stream",
}

const detectType = (bytes: Uint8Array): DetectedType => {
  if (hasSignature(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { label: "PNG image", mime: "image/png" }
  }
  if (hasSignature(bytes, 0, [0xff, 0xd8, 0xff])) {
    return { label: "JPEG image", mime: "image/jpeg" }
  }
  const gif = asciiAt(bytes, 0, 6)
  if (gif === "GIF87a" || gif === "GIF89a") {
    return { label: "GIF image", mime: "image/gif" }
  }
  if (asciiAt(bytes, 0, 5) === "%PDF-") {
    return { label: "PDF document", mime: "application/pdf" }
  }
  if (isZipBytes(bytes)) {
    return { label: "ZIP archive", mime: "application/zip" }
  }
  if (hasSignature(bytes, 0, [0x1f, 0x8b])) {
    return { label: "GZIP archive", mime: "application/gzip" }
  }
  if (asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 4) === "WAVE") {
    return { label: "WAV audio", mime: "audio/wav" }
  }
  if (
    asciiAt(bytes, 0, 3) === "ID3" ||
    ((bytes[0] ?? 0) === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
  ) {
    return { label: "MP3 audio", mime: "audio/mpeg" }
  }
  if (asciiAt(bytes, 4, 4) === "ftyp") {
    return { label: "MP4 video", mime: "video/mp4" }
  }
  if (hasSignature(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const header = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 64)))
    return header.toLowerCase().includes("matroska")
      ? { label: "Matroska video", mime: "video/x-matroska" }
      : { label: "WebM video", mime: "video/webm" }
  }
  if (hasSignature(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) {
    return { label: "ELF binary", mime: "application/x-elf" }
  }
  return UNKNOWN_TYPE
}

const EXPECTED_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".elf": "application/x-elf",
}

/* -------------------------------------------------------------------------- */
/* ZIP helpers                                                                */
/* -------------------------------------------------------------------------- */

type ZipEntries = Record<string, OwnedBytes>

const ZIP_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
type ZipLevel = (typeof ZIP_LEVELS)[number]

const zipLevel = (value: number): ZipLevel => {
  const rounded = clamp(Math.round(value), 0, 9)
  return ZIP_LEVELS[rounded] ?? 6
}

const createZip = async (entries: ZipEntries, level: number): Promise<OwnedBytes> => {
  const { zip } = await import("fflate")
  return new Promise<OwnedBytes>((resolve, reject) => {
    zip(entries, { level: zipLevel(level) }, (error, data) => {
      if (error !== null) {
        reject(new Error(`The ZIP could not be created: ${error.message}`))
        return
      }
      resolve(data)
    })
  })
}

const readZip = async (bytes: OwnedBytes): Promise<ZipEntries> => {
  const { unzip } = await import("fflate")
  return new Promise<ZipEntries>((resolve, reject) => {
    unzip(bytes, (error, data) => {
      if (error !== null) {
        reject(new Error(`This is not a readable ZIP archive: ${error.message}`))
        return
      }
      resolve(data)
    })
  })
}

const readZipOrFail = async (name: string, bytes: OwnedBytes): Promise<ZipEntries> => {
  try {
    return await readZip(bytes)
  } catch (cause) {
    return fail(`${name} could not be read. ${messageOf(cause)}`)
  }
}

const sanitizeZipPath = (value: string, fallback = "file"): string => {
  const path = value
    .replaceAll("\\", "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
    .join("/")
  return path.length > 0 ? path : fallback
}

const sanitizeFileName = (value: string, fallback: string): string => {
  const cleaned = value
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
  return cleaned.length > 0 ? cleaned : fallback
}

const ensureZipName = (value: string, fallback: string): string => {
  const name = sanitizeFileName(value, fallback)
  return name.toLowerCase().endsWith(".zip") ? name : `${name}.zip`
}

const uniqueZipPath = (path: string, used: Set<string>): string => {
  const candidate = path.length > 0 ? path : "file"
  if (!used.has(candidate.toLowerCase())) {
    used.add(candidate.toLowerCase())
    return candidate
  }
  const slash = candidate.lastIndexOf("/")
  const dot = candidate.lastIndexOf(".")
  const hasExtension = dot > slash + 1
  const stem = hasExtension ? candidate.slice(0, dot) : candidate
  const extension = hasExtension ? candidate.slice(dot) : ""
  let counter = 2
  for (;;) {
    const next = `${stem}-${counter}${extension}`
    if (!used.has(next.toLowerCase())) {
      used.add(next.toLowerCase())
      return next
    }
    counter += 1
  }
}

interface ZipNode {
  readonly name: string
  directory: boolean
  size: number
  readonly children: Map<string, ZipNode>
}

const zipNode = (name: string, directory: boolean): ZipNode => ({
  name,
  directory,
  size: 0,
  children: new Map(),
})

const insertZipPath = (root: ZipNode, path: string, size: number): void => {
  const segments = path.split("/").filter((segment) => segment.length > 0)
  let current = root
  for (const [index, segment] of segments.entries()) {
    const isFile = index === segments.length - 1
    let child = current.children.get(segment)
    if (child === undefined) {
      child = zipNode(segment, !isFile)
      current.children.set(segment, child)
    }
    if (isFile) {
      child.directory = false
      child.size = size
    }
    current = child
  }
}

interface ZipRenderState {
  readonly lines: string[]
  readonly limit: number
  readonly nested: ReadonlyMap<string, ReadonlyArray<string>>
  count: number
  truncated: boolean
}

const renderZipNode = (
  node: ZipNode,
  depth: number,
  parentPath: string,
  state: ZipRenderState,
): void => {
  const entries = [...node.children.values()].toSorted(
    (left, right) =>
      Number(right.directory) - Number(left.directory) || left.name.localeCompare(right.name),
  )
  for (const entry of entries) {
    if (state.count >= state.limit) {
      state.truncated = true
      return
    }
    const path = parentPath.length === 0 ? entry.name : `${parentPath}/${entry.name}`
    const indent = "  ".repeat(depth)
    if (entry.directory) {
      state.lines.push(`${indent}${entry.name}/`)
      state.count += 1
      renderZipNode(entry, depth + 1, path, state)
      continue
    }
    const nestedLines = state.nested.get(path)
    state.lines.push(
      `${indent}${entry.name}  ${formatBytes(entry.size)}${
        nestedLines === undefined ? "" : "  [nested ZIP, one level]"
      }`,
    )
    state.count += 1
    if (nestedLines !== undefined) {
      for (const line of nestedLines) {
        if (state.count >= state.limit) {
          state.truncated = true
          return
        }
        state.lines.push(`${indent}  ${line}`)
        state.count += 1
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* ZIP tools                                                                  */
/* -------------------------------------------------------------------------- */

const zipCreate = defineTool(
  "zip-create",
  async (input) => {
    const files = requireFiles(input, "Stage at least one file to bundle.")
    const archiveName = ensureZipName(
      optionString(input, "archiveName", "archive.zip"),
      "archive.zip",
    )
    const level = optionNumber(input, "level", 6)
    const used = new Set<string>()
    const entries: ZipEntries = {}
    const rows: string[] = []
    let rawBytes = 0

    for (const file of files) {
      const bytes = await readWholeFile(file)
      const relativePath = relativePathOf(file)
      const source = relativePath.length > 0 ? relativePath : file.name
      const path = uniqueZipPath(sanitizeZipPath(source), used)
      entries[path] = bytes
      rawBytes += bytes.byteLength
      rows.push(`${path}\t${formatBytes(bytes.byteLength)}`)
    }

    const zipped = await createZip(entries, level)
    const saved = rawBytes - zipped.byteLength
    const ratio = rawBytes === 0 ? 0 : (saved / rawBytes) * 100
    return {
      text: [
        `Zip Box · ${plural(files.length, "file")}`,
        `Archive: ${archiveName}`,
        `Raw: ${formatBytes(rawBytes)} → ZIP: ${formatBytes(zipped.byteLength)} (${ratio.toFixed(1)}% saved)`,
        "",
        ...rows,
        "",
        "Deflated where it helped. Nothing left the browser.",
      ].join("\n"),
      files: [makeFile(archiveName, "application/zip", [zipped])],
    }
  },
  "Zipped",
)

interface EntryRule {
  readonly pattern: string
  readonly include: boolean
}

interface EntrySelection {
  readonly includeAll: boolean
  readonly rules: ReadonlyArray<EntryRule>
}

const parseEntrySelection = (text: string): EntrySelection => {
  if (text.trim().toLowerCase() === "all") return { includeAll: true, rules: [] }
  const rules: EntryRule[] = []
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

const matchesEntryPattern = (pattern: string, path: string): boolean => {
  const normalized = pattern.replaceAll("\\", "/")
  if (wildcardMatch(normalized, path)) return true
  if (normalized.includes("/")) return false
  const name = path.slice(path.lastIndexOf("/") + 1)
  return wildcardMatch(normalized, name)
}

const isEntrySelected = (path: string, selection: EntrySelection): boolean => {
  let selected = selection.includeAll
  for (const rule of selection.rules) {
    if (matchesEntryPattern(rule.pattern, path)) selected = rule.include
  }
  return selected
}

const zipTool = defineTool(
  "zip-tool",
  async (input) => {
    const archive = requireFile(input, "Stage a ZIP archive to open.")
    const bytes = await readWholeFile(archive)
    if (!isZipBytes(bytes)) {
      fail(`${archive.name} does not have a ZIP signature. Stage a real .zip archive.`)
    }

    const files = await readZipOrFail(archive.name, bytes)

    const entries = Object.entries(files)
      .filter(([path]) => !path.endsWith("/"))
      .toSorted(([left], [right]) => left.localeCompare(right))
    if (entries.length === 0) {
      return { text: `${archive.name} is a valid ZIP but contains no files to extract.` }
    }

    const selection = parseEntrySelection(optionString(input, "entries", ""))
    const selected = entries.filter(([path]) => isEntrySelected(path, selection))
    const pathWidth = Math.min(64, Math.max(...entries.map(([path]) => path.length)))
    const listing = entries.map(([path, data]) => {
      const mark = isEntrySelected(path, selection) ? "x" : " "
      return `[${mark}] ${path.padEnd(pathWidth)}\t${formatBytes(data.byteLength)}`
    })
    const folders = new Set<string>()
    for (const [path] of entries) {
      const parts = path.split("/")
      for (let index = 1; index < parts.length; index += 1) {
        folders.add(parts.slice(0, index).join("/"))
      }
    }

    const header = [
      `Zip Open · ${archive.name}`,
      `${plural(entries.length, "file")} · ${plural(folders.size, "folder")} · ${formatBytes(
        entries.reduce((total, [, data]) => total + data.byteLength, 0),
      )}`,
      selection.rules.length === 0
        ? "Selection: every entry."
        : `Selection: ${plural(selected.length, "entry", "entries")} matched by the Entries field.`,
      "",
      ...listing,
    ]

    if (selected.length === 0) {
      return {
        text: [
          ...header,
          "",
          "No entries matched. Paste a path above into Entries, or clear the field to take everything.",
          "No ZIP was created.",
        ].join("\n"),
      }
    }

    const selectedEntries: ZipEntries = {}
    for (const [path, data] of selected) selectedEntries[path] = data
    const zipped = await createZip(selectedEntries, 6)
    const outputName = ensureZipName(`${baseName(archive.name)}-selected.zip`, "selected-files.zip")

    return {
      text: [
        ...header,
        "",
        `Selected ${selected.length} of ${entries.length} entries → ${outputName} (${formatBytes(
          zipped.byteLength,
        )}).`,
        "Copy any [x] line into Entries to change the next extraction.",
      ].join("\n"),
      files: [makeFile(outputName, "application/zip", [zipped])],
    }
  },
  "Selected",
)

const batchRename = defineTool(
  "batch-rename",
  async (input) => {
    const files = requireFiles(input, "Stage the files you want to rename.")
    const pattern = optionString(input, "pattern", "{name}-{index}.{ext}")
    const start = Math.max(1, Math.round(optionNumber(input, "start", 1)))
    const padding = clamp(Math.round(optionNumber(input, "padding", 3)), 1, 8)
    const archiveName = ensureZipName(
      optionString(input, "archiveName", "renamed.zip"),
      "renamed.zip",
    )
    const entries: ZipEntries = {}
    const used = new Set<string>()
    const rows: string[] = []

    for (const [position, file] of files.entries()) {
      const index = start + position
      const extension = fileExtension(file.name)
      const extensionToken = extension.startsWith(".") ? extension.slice(1) : extension
      const padded = String(index).padStart(padding, "0")
      let candidate = pattern
        .replaceAll("{name}", baseName(file.name))
        .replaceAll("{index}", padded)
        .replaceAll("{ext}", extensionToken)
      if (!pattern.includes("{ext}") && extension.length > 0) candidate += extension
      const renamed = uniqueZipPath(sanitizeFileName(candidate, `file-${padded}${extension}`), used)
      const bytes = await readWholeFile(file)
      entries[renamed] = bytes
      rows.push(`${file.name} → ${renamed}\t${formatBytes(bytes.byteLength)}`)
    }

    const zipped = await createZip(entries, 6)
    return {
      text: [
        `Batch Rename · ${plural(files.length, "file")}`,
        `Pattern: ${pattern} · start ${start} · width ${padding}`,
        "",
        ...rows,
        "",
        `Output: ${archiveName} (${formatBytes(zipped.byteLength)})`,
        "Collisions get a -2, -3 suffix. The originals are untouched.",
      ].join("\n"),
      files: [makeFile(archiveName, "application/zip", [zipped])],
    }
  },
  "Renamed",
)

/* -------------------------------------------------------------------------- */
/* Comparing and identifying files                                            */
/* -------------------------------------------------------------------------- */

const duplicateFiles = defineTool(
  "duplicate-files",
  async (input) => {
    const files = requireFiles(input, "Stage files to hunt for duplicate content.")
    const algorithm = hashAlgorithm(optionString(input, "algorithm", "SHA-256"))
    const groups = new Map<
      string,
      { readonly hash: string; readonly size: number; names: string[] }
    >()
    const failures: string[] = []
    let checked = 0

    for (const file of files) {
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
        failures.push(`${file.name}: ${messageOf(cause)}`)
      }
    }

    const duplicates = [...groups.values()]
      .filter((group) => group.names.length > 1)
      .toSorted(
        (left, right) =>
          right.size * (right.names.length - 1) - left.size * (left.names.length - 1),
      )
    const extraCopies = duplicates.reduce((total, group) => total + group.names.length - 1, 0)
    const recoverable = duplicates.reduce(
      (total, group) => total + group.size * (group.names.length - 1),
      0,
    )

    if (checked < 2) {
      return {
        text: [
          `Duplicate Hunt · ${algorithm}`,
          files.length < 2
            ? "Stage at least two files. One file cannot form a duplicate group."
            : "Not enough files could be read to compare.",
          ...(failures.length > 0
            ? ["", "Could not read:", ...failures.map((line) => `- ${line}`)]
            : []),
        ].join("\n"),
      }
    }

    const body =
      duplicates.length === 0
        ? [`No duplicate content found. All ${checked} readable files have unique hashes.`]
        : [
            `Found ${plural(duplicates.length, "duplicate group")} · ${plural(
              extraCopies,
              "extra copy",
              "extra copies",
            )} · ${formatBytes(recoverable)} recoverable.`,
            "",
            ...duplicates.flatMap((group, index) => [
              `Group ${index + 1} · ${group.hash.slice(0, 24)}… · ${formatBytes(group.size)} each`,
              ...group.names.map((name) => `  ${name}`),
              "",
            ]),
          ]

    return {
      text: [
        `Duplicate Hunt · ${algorithm}`,
        `${checked} files checked · names never compared`,
        "",
        ...body,
        ...(failures.length > 0
          ? ["", "Could not read:", ...failures.map((line) => `- ${line}`)]
          : []),
      ].join("\n"),
    }
  },
  "Compared",
)

const compareContext = (bytes: Uint8Array, offset: number): string => {
  if (offset >= bytes.length) return "(end of file)"
  return `@0x${offset.toString(16).padStart(4, "0")} ${hexBytes(bytes.subarray(offset, offset + 8))}`
}

const pickTwoFiles = (files: ReadonlyArray<File>, message: string): readonly [File, File] => {
  const left = files[0]
  const right = files[1]
  if (left === undefined || right === undefined) return fail(message)
  return [left, right]
}

const fileCompare = defineTool(
  "file-compare",
  async (input) => {
    const files = requireFiles(input, "Stage two files to compare.")
    const [leftFile, rightFile] = pickTwoFiles(
      files,
      "File Match needs two files. Stage a second file and run again.",
    )

    const [left, right] = await Promise.all([readWholeFile(leftFile), readWholeFile(rightFile)])
    const [leftHash, rightHash] = await Promise.all([
      digestHex("SHA-256", left),
      digestHex("SHA-256", right),
    ])
    const sharedLength = Math.min(left.byteLength, right.byteLength)
    let firstDifference = -1
    for (let offset = 0; offset < sharedLength; offset += 1) {
      if (left[offset] !== right[offset]) {
        firstDifference = offset
        break
      }
    }
    const identical = left.byteLength === right.byteLength && firstDifference === -1
    const differenceAt = firstDifference === -1 ? sharedLength : firstDifference
    const extras = files.length - 2

    const header = [
      `File Match · SHA-256`,
      `Left: ${leftFile.name} · ${formatBytes(left.byteLength)}`,
      `Right: ${rightFile.name} · ${formatBytes(right.byteLength)}`,
      ...(extras > 0 ? [`Ignoring ${plural(extras, "extra file")} on the desk.`] : []),
      "",
    ]

    if (identical) {
      return {
        text: [
          ...header,
          `Identical: yes. Both files are byte-for-byte the same.`,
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
      firstDifference === -1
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

    return {
      text: [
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
  },
  "Compared",
)

const fileInspector = defineTool(
  "file-inspector",
  async (input) => {
    const file = requireFile(input, "Stage a file to inspect.")
    const head = await readHead(file, 32)
    const detected = detectType(head)
    const extension = fileExtension(file.name) || "(none)"
    const mime =
      file.type.length > 0 && file.type !== "application/octet-stream" ? file.type : detected.mime
    const modified =
      Number.isFinite(file.lastModified) && file.lastModified > 0
        ? new Date(file.lastModified).toISOString()
        : "Not provided by the browser"
    const expected = EXPECTED_MIME_BY_EXTENSION[extension]

    const warning =
      expected !== undefined && detected !== UNKNOWN_TYPE && expected !== detected.mime
        ? [
            `Warning: the extension ${extension} usually means ${expected}, but the bytes say ${detected.mime}.`,
          ]
        : []

    return {
      text: [
        `File Peek · ${file.name}`,
        `Type: ${detected.label}`,
        `MIME: ${mime}`,
        `Extension: ${extension}`,
        `Size: ${formatBytes(file.size)} (${file.size.toLocaleString("en-US")} bytes)`,
        `Last modified: ${modified}`,
        "",
        `Magic bytes (first ${head.length}):`,
        `  0x0000  ${hexBytes(head)}`,
        ...warning,
        "",
        "The type is read from the signature, not the file name.",
      ].join("\n"),
    }
  },
  "Inspected",
)

const fileTypeDetector = defineTool(
  "file-type-detector",
  async (input) => {
    const files = requireFiles(input, "Stage one or more files to sniff.")
    const rows: string[] = []

    for (const [index, file] of files.entries()) {
      const head = await readHead(file, 64)
      const detected = detectType(head)
      const extension = fileExtension(file.name)
      const expected = EXPECTED_MIME_BY_EXTENSION[extension]
      const note =
        expected !== undefined && detected !== UNKNOWN_TYPE && expected !== detected.mime
          ? [`   Note: ${extension} points at ${expected}. The content wins.`]
          : []
      rows.push(
        `${index + 1}. ${file.name}`,
        `   Type: ${detected.label}`,
        `   MIME: ${detected.mime}`,
        `   Magic: ${hexBytes(head, 12) || "(empty file)"}`,
        ...note,
      )
    }

    return {
      text: [
        "Type Sniff · content only",
        `${plural(files.length, "file")} checked`,
        "",
        ...rows,
        "",
        "Extensions are shown only to point out a mismatch. Detection uses magic bytes.",
      ].join("\n"),
    }
  },
  "Sniffed",
)

/* -------------------------------------------------------------------------- */
/* Archive browsing and folder mapping                                        */
/* -------------------------------------------------------------------------- */

const zipBrowser = defineTool(
  "zip-browser",
  async (input) => {
    const archive = requireFile(input, "Stage a ZIP archive to look inside.")
    const maxEntries = clamp(Math.round(optionNumber(input, "maxEntries", 200)), 10, 2000)
    const bytes = await readWholeFile(archive)
    if (!isZipBytes(bytes)) {
      fail(`${archive.name} does not have a ZIP signature. Stage a real .zip archive.`)
    }

    const files = await readZipOrFail(archive.name, bytes)

    const entries = Object.entries(files)
      .filter(([path, data]) => !path.endsWith("/") && data !== undefined)
      .toSorted(([left], [right]) => left.localeCompare(right))
    if (entries.length === 0) {
      return { text: `${archive.name} is a valid ZIP but contains no files to list.` }
    }

    const root = zipNode("", true)
    const folders = new Set<string>()
    let totalBytes = 0
    for (const [path, data] of entries) {
      insertZipPath(root, path, data.byteLength)
      totalBytes += data.byteLength
      const parts = path.split("/")
      for (let index = 1; index < parts.length; index += 1) {
        folders.add(parts.slice(0, index).join("/"))
      }
    }

    const nested = new Map<string, ReadonlyArray<string>>()
    let nestedCount = 0
    for (const [path, data] of entries) {
      if (nestedCount >= 10 || (fileExtension(path) !== ".zip" && !isZipBytes(data))) continue
      nestedCount += 1
      try {
        const inner = await readZip(data)
        const innerEntries = Object.entries(inner)
          .filter(([innerPath]) => !innerPath.endsWith("/"))
          .toSorted(([left], [right]) => left.localeCompare(right))
        const lines = innerEntries
          .slice(0, 25)
          .map(([innerPath, innerData]) => `${innerPath}  ${formatBytes(innerData.byteLength)}`)
        if (innerEntries.length > 25) {
          lines.push(`… ${innerEntries.length - 25} more nested entries`)
        }
        nested.set(path, lines.length === 0 ? ["(empty archive)"] : lines)
      } catch {
        nested.set(path, ["[nested ZIP could not be opened]"])
      }
    }

    const state: ZipRenderState = {
      lines: [],
      limit: maxEntries,
      nested,
      count: 0,
      truncated: false,
    }
    renderZipNode(root, 0, "", state)

    return {
      text: [
        `Archive Look · ${archive.name}`,
        `${plural(entries.length, "file")} · ${plural(folders.size, "folder")} · ${formatBytes(
          totalBytes,
        )}`,
        "",
        ...state.lines,
        ...(state.truncated ? ["", "… more entries are hidden. Raise Entries to show more."] : []),
        "",
        "Nested ZIPs are opened one level deep. Nothing was extracted to disk.",
      ].join("\n"),
    }
  },
  "Browsed",
)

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

const folderInspector = defineTool(
  "folder-inspector",
  async (input) => {
    const files = input.files
    if (files.length === 0) {
      return {
        text: [
          "Folder Map needs a folder drop.",
          "Drop a folder onto the page, then run again. The browser reads its names locally.",
        ].join("\n"),
      }
    }
    const paths = files.map(relativePathOf).filter((path) => path.length > 0 && path.includes("/"))
    if (paths.length === 0) {
      return {
        text: [
          "Folder Map needs a folder, not loose files.",
          "The staged files arrived without folder paths. Drop the whole folder onto the page so the browser can share its relative paths.",
          "Nothing was uploaded, and no file contents were read.",
        ].join("\n"),
      }
    }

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
      const extension = fileExtension(file.name) || "(none)"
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

    const sortBy = optionString(input, "sortBy", "count")
    const table = [...rows.values()].toSorted((left, right) => {
      if (sortBy === "size")
        return right.bytes - left.bytes || left.extension.localeCompare(right.extension)
      if (sortBy === "name")
        return left.extension.localeCompare(right.extension) || left.mime.localeCompare(right.mime)
      return right.files - left.files || left.extension.localeCompare(right.extension)
    })

    const extWidth = Math.max(9, Math.min(20, ...table.map((row) => row.extension.length)))
    const mimeWidth = Math.max(16, Math.min(34, ...table.map((row) => row.mime.length)))
    const rowLines = table.map((row) => {
      const share = totalBytes === 0 ? 0 : (row.bytes / totalBytes) * 100
      return `${cell(row.extension, extWidth)}  ${cell(row.mime, mimeWidth)}  ${String(
        row.files,
      ).padStart(5)}  ${formatBytes(row.bytes).padStart(9)}  ${`${share.toFixed(1)}%`.padStart(6)}`
    })

    const folderLabel =
      roots.size === 1 ? ([...roots][0] ?? "folder") : `${roots.size} folder roots`

    return {
      text: [
        `Folder Map · ${folderLabel}`,
        `${plural(totalFiles, "file")} · ${plural(directories.size, "folder")} · ${formatBytes(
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
      ].join("\n"),
    }
  },
  "Mapped",
)

/* -------------------------------------------------------------------------- */
/* Hashing and hex                                                            */
/* -------------------------------------------------------------------------- */

const fileHash = defineTool(
  "file-hash",
  async (input) => {
    const files = requireFiles(input, "Stage files to hash.")
    const algorithm = hashAlgorithm(optionString(input, "algorithm", "SHA-256"))
    const uppercase = optionBoolean(input, "uppercase", false)
    const rows: string[] = []
    const failures: string[] = []

    for (const file of files) {
      try {
        const bytes = await readWholeFile(file)
        const hash = await digestHex(algorithm, bytes)
        rows.push(
          `${file.name} · ${formatBytes(file.size)}`,
          uppercase ? hash.toUpperCase() : hash,
          "",
        )
      } catch (cause) {
        failures.push(`${file.name}: ${messageOf(cause)}`)
      }
    }

    return {
      text: [
        `Checksum · ${algorithm}`,
        `${plural(files.length, "file")} · hex output`,
        "",
        ...rows,
        ...(failures.length > 0 ? ["Could not read:", ...failures.map((line) => `- ${line}`)] : []),
        "Compare the full hex string with the published checksum.",
      ].join("\n"),
    }
  },
  "Hashed",
)

interface SearchPattern {
  readonly bytes: OwnedBytes
  readonly mode: "text" | "hex"
}

const parseSearchPattern = (value: string): SearchPattern | undefined => {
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

const findOccurrences = (haystack: Uint8Array, needle: Uint8Array): ReadonlyArray<number> => {
  if (needle.length === 0 || needle.length > haystack.length) return []
  const matches: number[] = []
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

const hexViewer = defineTool(
  "hex-viewer",
  async (input) => {
    const file = requireFile(input, "Stage a file to look at its bytes.")
    const head = await readHead(file, 4096)
    const requested = clamp(Math.round(optionNumber(input, "bytes", 256)), 16, 4096)
    const pattern = parseSearchPattern(optionString(input, "search", ""))
    const matches = pattern === undefined ? [] : findOccurrences(head, pattern.bytes)
    const lastMatch = matches.at(-1) ?? -1
    const displayLength = Math.min(
      head.length,
      Math.max(requested, lastMatch === -1 ? 0 : lastMatch + (pattern?.bytes.length ?? 0)),
    )

    const rows: string[] = []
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
      const isMatchRow =
        pattern !== undefined &&
        matches.some((match) => match < offset + 16 && match + pattern.bytes.length > offset)
      rows.push(
        `${offset.toString(16).padStart(8, "0")}  ${hexText}  |${ascii}|${
          isMatchRow ? "  ← match" : ""
        }`,
      )
    }

    const searchBlock: string[] =
      pattern === undefined
        ? []
        : matches.length === 0
          ? [
              `Search "${optionString(input, "search", "")}" (${pattern.mode}): no matches in the first 4 KB.`,
            ]
          : [
              `Search "${optionString(input, "search", "")}" (${pattern.mode}, ${
                pattern.bytes.length
              } bytes): ${plural(matches.length, "match", "matches")}`,
              ...matches.map(
                (match) =>
                  `  0x${match.toString(16).padStart(8, "0")} (${match})  ${hexBytes(
                    head.subarray(match, match + 12),
                  )}`,
              ),
            ]

    return {
      text: [
        `Hex Peek · ${file.name}`,
        `Size: ${formatBytes(file.size)} · showing ${formatBytes(displayLength)} of the first ${formatBytes(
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
  },
  "Dumped",
)

/* -------------------------------------------------------------------------- */
/* Batch image conversion                                                     */
/* -------------------------------------------------------------------------- */

type ImageFormat = "webp" | "jpeg" | "png"

interface ImageFormatInfo {
  readonly label: string
  readonly mime: string
  readonly extension: string
}

const IMAGE_FORMATS: Readonly<Record<ImageFormat, ImageFormatInfo>> = {
  webp: { label: "WebP", mime: "image/webp", extension: "webp" },
  jpeg: { label: "JPEG", mime: "image/jpeg", extension: "jpg" },
  png: { label: "PNG", mime: "image/png", extension: "png" },
}

const imageFormat = (value: string): ImageFormat =>
  value === "jpeg" || value === "jpg" ? "jpeg" : value === "png" ? "png" : "webp"

interface DecodedImage {
  readonly width: number
  readonly height: number
  readonly source: CanvasImageSource
  readonly release: () => void
}

const decodeImage = async (file: File): Promise<DecodedImage> => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        width: bitmap.width,
        height: bitmap.height,
        source: bitmap,
        release: () => bitmap.close(),
      }
    } catch {
      // Fall through to the image-element decoder for formats createImageBitmap skips.
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      if (image.naturalWidth === 0 || image.naturalHeight === 0) {
        URL.revokeObjectURL(url)
        reject(new Error("The image has no readable pixels."))
        return
      }
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
        source: image,
        release: () => URL.revokeObjectURL(url),
      })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("The browser could not decode this image."))
    }
    image.src = url
  })
}

interface EncodedImage {
  readonly blob: Blob
  readonly width: number
  readonly height: number
}

const encodeImage = async (
  decoded: DecodedImage,
  info: ImageFormatInfo,
  maxWidth: number,
  quality: number,
): Promise<EncodedImage> => {
  const scale = decoded.width > maxWidth ? maxWidth / decoded.width : 1
  const width = Math.max(1, Math.round(decoded.width * scale))
  const height = Math.max(1, Math.round(decoded.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")

  if (info.mime === "image/jpeg") {
    context.fillStyle = "#ffffff"
    context.fillRect(0, 0, width, height)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(decoded.source, 0, 0, width, height)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, info.mime, quality / 100),
  )
  if (blob === null) throw new Error(`The browser could not encode ${info.label}.`)
  return { blob, width, height }
}

const batchImages = defineTool(
  "batch-images",
  async (input) => {
    const files = requireFiles(input, "Stage one or more images.")
    const format = imageFormat(optionString(input, "format", "webp").toLowerCase())
    const info = IMAGE_FORMATS[format]
    const maxWidth = clamp(Math.round(optionNumber(input, "maxWidth", 1600)), 16, 10000)
    const quality = clamp(Math.round(optionNumber(input, "quality", 80)), 1, 100)
    const archiveName = ensureZipName(
      optionString(input, "archiveName", "batch-images.zip"),
      "batch-images.zip",
    )
    const used = new Set<string>()
    const entries: ZipEntries = {}
    const records: string[] = []
    const failures: string[] = []
    let sourceBytes = 0
    let outputBytes = 0

    for (const file of files) {
      let decoded: DecodedImage | undefined
      try {
        decoded = await decodeImage(file)
        const encoded = await encodeImage(decoded, info, maxWidth, quality)
        const bytes = new Uint8Array(await encoded.blob.arrayBuffer())
        const stem = baseName(file.name)
        const name = uniqueZipPath(
          sanitizeFileName(`${stem}.${info.extension}`, `image.${info.extension}`),
          used,
        )
        entries[name] = bytes
        const outputFile = makeFile(name, info.mime, [bytes])
        records.push(
          `${file.name} → ${outputFile.name} · ${decoded.width}×${decoded.height} → ${encoded.width}×${encoded.height} · ${formatBytes(
            file.size,
          )} → ${formatBytes(bytes.byteLength)}`,
        )
        sourceBytes += file.size
        outputBytes += bytes.byteLength
      } catch (cause) {
        failures.push(`${file.name}: ${messageOf(cause)}`)
      } finally {
        decoded?.release()
      }
    }

    if (Object.keys(entries).length === 0) {
      return {
        text: [
          `Batch Snapshot · ${info.label}`,
          `0 of ${files.length} images processed. No ZIP was created.`,
          "",
          "Skipped:",
          ...failures.map((line) => `- ${line}`),
          "",
          "Nothing was uploaded. Try a PNG, JPEG, WebP, GIF, or SVG and run again.",
        ].join("\n"),
      }
    }

    const zipped = await createZip(entries, 6)
    const outputFile = makeFile(archiveName, "application/zip", [zipped])
    return {
      text: [
        `Batch Snapshot · ${info.label} · max ${maxWidth}px · quality ${quality}%`,
        `${records.length} of ${files.length} images processed · ${formatBytes(
          sourceBytes,
        )} → ${formatBytes(outputBytes)}`,
        `ZIP: ${outputFile.name} (${formatBytes(zipped.byteLength)})`,
        "",
        ...records,
        ...(failures.length > 0 ? ["", "Skipped:", ...failures.map((line) => `- ${line}`)] : []),
        "",
        "One bad file does not stop the rest.",
      ].join("\n"),
      files: [outputFile],
    }
  },
  "Converted",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "zip-create": zipCreate,
  "zip-tool": zipTool,
  "batch-rename": batchRename,
  "duplicate-files": duplicateFiles,
  "file-compare": fileCompare,
  "file-inspector": fileInspector,
  "file-type-detector": fileTypeDetector,
  "zip-browser": zipBrowser,
  "folder-inspector": folderInspector,
  "file-hash": fileHash,
  "hex-viewer": hexViewer,
  "batch-images": batchImages,
}
