import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchFileInput,
  extensionOf,
  isZipSignature,
  readHead,
  readWholeFile,
} from "../_shared/files.ts"
import { abortIfNeeded, fileInputError, plural } from "../_shared/input.ts"
import {
  inspectZip,
  readZipEntries,
  type ZipInspectEntry,
} from "../_shared/zip.ts"

type ZipBrowserValues = ValuesOf<typeof meta.fields>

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
      `${indent}${entry.name}  ${fmt.bytes(entry.size)}${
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

const nestedListing = async (
  bytes: Uint8Array,
  entry: ZipInspectEntry,
): Promise<ReadonlyArray<string>> => {
  try {
    const selected = await readZipEntries(bytes, { include: (candidate) => candidate.name === entry.name })
    const nestedBytes = selected[entry.name]
    if (nestedBytes === undefined || !isZipSignature(nestedBytes)) {
      return ["[nested ZIP could not be opened]"]
    }
    const inner = (await inspectZip(nestedBytes))
      .filter((candidate) => !candidate.name.endsWith("/"))
      .toSorted((left, right) => left.name.localeCompare(right.name))
    const lines = inner
      .slice(0, 25)
      .map((candidate) => `${candidate.name}  ${fmt.bytes(candidate.size)}`)
    if (inner.length > 25) lines.push(`… ${inner.length - 25} more nested entries`)
    return lines.length === 0 ? ["(empty archive)"] : lines
  } catch {
    return ["[nested ZIP could not be opened]"]
  }
}

const browseZip = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ZipBrowserValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const archive =
    input.files[0] ?? fileInputError("Stage a ZIP archive to look inside.")
  const maxEntries = Math.min(2000, Math.max(10, Math.round(input.values.maxEntries)))
  abortIfNeeded(signal)
  progress(10, "Reading archive")
  const bytes = await readWholeFile(archive)
  if (!isZipSignature(bytes)) {
    fileInputError(`${archive.name} does not have a ZIP signature. Stage a real .zip archive.`)
  }

  const entries = (await inspectZip(bytes))
    .filter((entry) => !entry.name.endsWith("/"))
    .toSorted((left, right) => left.name.localeCompare(right.name))
  if (entries.length === 0) {
    return {
      blocks: [B.notice("info", "The archive is empty", `${archive.name} contains no files to list.`)],
      primaryText: `${archive.name} is a valid ZIP but contains no files to list.`,
    }
  }

  const root = zipNode("", true)
  let totalBytes = 0
  for (const entry of entries) {
    insertZipPath(root, entry.name, entry.size)
    totalBytes += entry.size
  }

  abortIfNeeded(signal)
  progress(55, "Looking for nested archives")
  const nested = new Map<string, ReadonlyArray<string>>()
  let nestedCount = 0
  for (const entry of entries) {
    if (nestedCount >= 10 || extensionOf(entry.name) !== ".zip") continue
    nestedCount += 1
    nested.set(entry.name, await nestedListing(bytes, entry))
  }

  abortIfNeeded(signal)
  progress(85, "Drawing tree")
  const state: ZipRenderState = {
    lines: [],
    limit: maxEntries,
    nested,
    count: 0,
    truncated: false,
  }
  renderZipNode(root, 0, "", state)
  const folders = foldersOf(entries)
  const rows = entries.slice(0, maxEntries).map((entry) => [
    entry.name,
    fmt.bytes(entry.size),
  ])
  progress(100, "Done")
  return {
    blocks: [
      B.stats([
        ["Archive", archive.name],
        ["Files", String(entries.length)],
        ["Folders", String(folders)],
        ["Unpacked", fmt.bytes(totalBytes)],
      ]),
      B.table(["Entry", "Size"], rows),
    ],
    primaryText: [
      `Archive Look · ${archive.name}`,
      `${plural(entries.length, "file")} · ${plural(folders, "folder")} · ${fmt.bytes(
        totalBytes,
      )}`,
      "",
      ...state.lines,
      ...(state.truncated ? ["", "… more entries are hidden. Raise Entries to show more."] : []),
      "",
      "Nested ZIPs are opened one level deep. Nothing was extracted to disk.",
    ].join("\n"),
  }
}

/**
 * The central directory gives names and sizes without unpacking the archive;
 * only up to ten nested ZIP entries are read, so browsing stays in the pooled
 * worker without trusting the archive's expansion size.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => {
    const head = await readHead(file, 4)
    return [
      {
        label: "Signature",
        value: isZipSignature(head) ? "ZIP" : "not a ZIP",
      },
    ]
  },
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not browse this ZIP", async () =>
      browseZip(input, ctx.progress, ctx.signal),
    ),
})
