import type { RecipeOutput } from "@liteutils/flow"

/**
 * Stack delivery (CONTRACTS §11.7).
 *
 * A stack keeps the folder layout of its inputs: an output that the tool
 * named `one-compressed.webp` for `photos/day-one/one.png` is delivered as
 * `photos/day-one/one-compressed.webp`. Recipe naming templates rename the
 * last segment only, so a template can never flatten or escape a folder.
 *
 * `fflate` is loaded lazily by `streamZip`, and the ZIP is streamed from the
 * stored output blobs one chunk at a time. Where the File System Access API
 * exists the stream goes straight to `showSaveFilePicker`'s writable; every
 * other environment gets a Blob download.
 */

export type DeliveryMode = "auto" | "zip" | "files" | "desk" | "folder"
export type ConcreteDeliveryMode = Exclude<DeliveryMode, "auto">

export interface DeliveryOutput {
  readonly path: string
  readonly size: number
  readonly mime: string
}

export interface DeliveryItem {
  readonly id: string
  readonly path: string
  readonly outputs: ReadonlyArray<DeliveryOutput>
}

export interface DeliveryStack {
  readonly id: string
  readonly name: string
  readonly delivery: RecipeOutput
  readonly items: ReadonlyArray<DeliveryItem>
  readonly combined?: DeliveryItem | undefined
}

/** One output with the relative path it will have in a ZIP or folder. */
export interface DeliveryPlanEntry {
  readonly itemId: string
  /** The path the stack store wrote the output under. */
  readonly outputPath: string
  /** The relative delivery path, with the input folders kept. */
  readonly path: string
  readonly size: number
  readonly mime: string
}

export interface ZipSource {
  readonly path: string
  readonly mime: string
  readonly read: () => Promise<Blob | null>
}

export interface ZipWriteResult {
  readonly zipped: number
  readonly skipped: number
}

export interface DeliveryResult {
  readonly ok: boolean
  readonly cancelled: boolean
  readonly mode: ConcreteDeliveryMode
  readonly files: number
  readonly message: string
}

export interface DeliverStackOptions {
  readonly readOutput: (itemId: string, outputPath: string) => Promise<File | null>
  readonly now?: Date
}

const FALLBACK_NAME = "output"
const DEFAULT_NAMING = "{name}.{ext}"
const STORED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "pdf", "mp4", "mp3", "zip"])
const STORED_MIME =
  /^(?:image\/(?:jpeg|png|webp)|application\/(?:pdf|zip)|video\/mp4|audio\/mpeg)$/i

const segmentsOf = (value: string): ReadonlyArray<string> =>
  value
    .replaceAll("\\", "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")

const sanitizeSegment = (value: string): string => {
  const cleaned = value
    .replace(/[<>:"|?*\p{Cc}]/gu, "-")
    .trim()
    .replace(/[. ]+$/, "")
  return cleaned.length > 0 && !/^\.+$/.test(cleaned) ? cleaned : FALLBACK_NAME
}

const normalizePath = (value: string, fallback = FALLBACK_NAME): string => {
  const segments = segmentsOf(value).map(sanitizeSegment)
  return segments.length > 0 ? segments.join("/") : fallback
}

const basename = (path: string): string => path.split("/").at(-1) ?? path

const dirname = (path: string): string => {
  const slash = path.lastIndexOf("/")
  return slash < 0 ? "" : path.slice(0, slash)
}

const stemOf = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? name : name.slice(0, dot)
}

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? "" : name.slice(dot + 1)
}

const joinPath = (...parts: ReadonlyArray<string>): string =>
  parts.flatMap((part) => segmentsOf(part).map(sanitizeSegment)).join("/")

/** Apply `{name}`, `{ext}`, `{index}` and `{date}` to one output name. */
export const deliveryName = (
  naming: string,
  outputName: string,
  index: number,
  date: string,
): string => {
  const template = naming.trim().length > 0 ? naming : DEFAULT_NAMING
  const name = stemOf(outputName)
  const extension = extensionOf(outputName)
  const filled = template
    .replaceAll("{name}", name)
    .replaceAll("{ext}", extension)
    .replaceAll("{index}", String(index))
    .replaceAll("{date}", date)
    .replaceAll("/", "-")
    .replaceAll("\\", "-")
  const clean = sanitizeSegment(filled)
  return clean
}

const folderFor = (itemPath: string, outputPath: string, combined: boolean): string => {
  if (combined) return ""
  const source = normalizePath(itemPath, FALLBACK_NAME)
  const sourceFolder = dirname(source)
  const outputFolder = dirname(outputPath)
  if (outputFolder.length === 0) return sourceFolder
  if (sourceFolder.length === 0) return outputFolder
  if (outputPath === source || outputPath.startsWith(`${sourceFolder}/`)) return outputFolder
  return joinPath(sourceFolder, outputFolder)
}

/** `_ (2)`, `_ (3)` … keeps two outputs from different files apart. */
export const collisionPath = (path: string, used: Set<string>): string => {
  if (!used.has(path)) {
    used.add(path)
    return path
  }
  const slash = path.lastIndexOf("/")
  const name = slash < 0 ? path : path.slice(slash + 1)
  const folder = slash < 0 ? "" : path.slice(0, slash + 1)
  const dot = name.lastIndexOf(".")
  const stem = dot <= 0 ? name : name.slice(0, dot)
  const extension = dot <= 0 ? "" : name.slice(dot)
  let index = 2
  for (;;) {
    const candidate = `${folder}${stem} (${index})${extension}`
    if (!used.has(candidate)) {
      used.add(candidate)
      return candidate
    }
    index += 1
  }
}

/**
 * Build the relative delivery paths for every settled output. Input folders
 * are kept, combined outputs sit at the root, and names follow the recipe's
 * naming template with collision suffixes.
 */
export const planStackDelivery = (
  stack: DeliveryStack,
  now: Date = new Date(),
): ReadonlyArray<DeliveryPlanEntry> => {
  const naming = stack.delivery.naming
  const date = now.toISOString().slice(0, 10)
  const used = new Set<string>()
  const plan: Array<DeliveryPlanEntry> = []

  const addItem = (item: DeliveryItem, index: number, combined: boolean): void => {
    for (const output of item.outputs) {
      const outputPath = normalizePath(output.path, `${FALLBACK_NAME}.${extensionOf(item.path)}`)
      const name = deliveryName(naming, basename(outputPath), index, date)
      const folder = folderFor(item.path, outputPath, combined)
      const path = collisionPath(joinPath(folder, name), used)
      plan.push({
        itemId: item.id,
        outputPath,
        path,
        size: Math.max(0, output.size),
        mime: output.mime,
      })
    }
  }

  stack.items.forEach((item, index) => addItem(item, index + 1, false))
  if (stack.combined !== undefined) {
    addItem(stack.combined, stack.items.length + 1, true)
  }
  return plan
}

const alreadyCompressed = (path: string, mime: string): boolean =>
  STORED_EXTENSIONS.has(extensionOf(basename(path)).toLowerCase()) || STORED_MIME.test(mime)

const pushChunks = async (
  blob: Blob,
  entry: { push: (chunk: Uint8Array, final?: boolean) => void },
  afterPush: () => Promise<void>,
): Promise<void> => {
  const reader = blob.stream().getReader()
  try {
    for (;;) {
      const next = await reader.read()
      if (next.done) break
      entry.push(next.value, false)
      await afterPush()
    }
  } finally {
    reader.releaseLock()
  }
  entry.push(new Uint8Array(0), true)
}

/**
 * Stream a ZIP to `sink`. Entries that are already compressed are stored with
 * `ZipPassThrough`; everything else goes through `ZipDeflate`. Reading each
 * output as a stream keeps one file in memory at a time, and the awaits make
 * a large archive yield to the page.
 */
export const streamZip = async (
  sources: ReadonlyArray<ZipSource>,
  sink: (chunk: Uint8Array) => void | Promise<void>,
): Promise<ZipWriteResult> => {
  const { Zip, ZipDeflate, ZipPassThrough } = await import("fflate")
  let failure: Error | null = null
  let pending: Promise<void> = Promise.resolve()
  const enqueue = (chunk: Uint8Array): void => {
    pending = pending.then(() => sink(chunk))
  }
  const zip = new Zip((error, chunk) => {
    if (error !== null) {
      failure = new Error(`The ZIP could not be created: ${error.message}`)
      return
    }
    enqueue(Uint8Array.from(chunk))
  })
  const settle = async (): Promise<void> => {
    await pending
    pending = Promise.resolve()
    if (failure !== null) throw failure
  }

  let zipped = 0
  let skipped = 0
  for (const source of sources) {
    const blob = await source.read()
    if (blob === null) {
      skipped += 1
      continue
    }
    const entry = alreadyCompressed(source.path, source.mime)
      ? new ZipPassThrough(source.path)
      : new ZipDeflate(source.path, { level: 6 })
    zip.add(entry)
    await pushChunks(blob, entry, async () => settle())
    zipped += 1
    await settle()
  }
  zip.end()
  await settle()
  return { zipped, skipped }
}

const downloadBlob = (file: File): void => {
  if (typeof document === "undefined") return
  const url = URL.createObjectURL(file)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = file.name
  anchor.rel = "noopener"
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const zipNameFor = (stackName: string): string => {
  const name = normalizePath(stackName, "stack.zip")
  return name.toLowerCase().endsWith(".zip") ? name : `${name}.zip`
}

interface SaveHandle {
  readonly name: string
  readonly createWritable: () => Promise<WritableStreamLike>
}

interface WritableStreamLike {
  readonly write: (data: Blob | Uint8Array | ArrayBuffer) => Promise<void>
  readonly close: () => Promise<void>
}

interface DirectoryHandleLike {
  readonly getDirectoryHandle: (
    name: string,
    options?: { readonly create?: boolean },
  ) => Promise<DirectoryHandleLike>
  readonly getFileHandle: (
    name: string,
    options?: { readonly create?: boolean },
  ) => Promise<{ readonly createWritable: () => Promise<WritableStreamLike> }>
}

interface FilePickerWindow {
  readonly showSaveFilePicker?: (options: {
    readonly suggestedName: string
    readonly types: ReadonlyArray<{
      readonly description: string
      readonly accept: Readonly<Record<string, ReadonlyArray<string>>>
    }>
  }) => Promise<SaveHandle>
  readonly showDirectoryPicker?: (options: {
    readonly mode: "readwrite"
  }) => Promise<DirectoryHandleLike>
}

const pickerWindow = (): FilePickerWindow | null => {
  if (typeof window === "undefined") return null
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- feature-detected File System Access API
  return window as unknown as FilePickerWindow
}

const isAbort = (cause: unknown): boolean =>
  typeof cause === "object" &&
  cause !== null &&
  "name" in cause &&
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- DOMException shape
  (cause as { readonly name?: unknown }).name === "AbortError"

const sourcesOf = (
  plan: ReadonlyArray<DeliveryPlanEntry>,
  readOutput: DeliverStackOptions["readOutput"],
): ReadonlyArray<ZipSource> =>
  plan.map((entry) => ({
    path: entry.path,
    mime: entry.mime,
    read: () => readOutput(entry.itemId, entry.outputPath),
  }))

const zipResult = (zipped: number, skipped: number, label: string): DeliveryResult => {
  if (zipped === 0) {
    return {
      ok: false,
      cancelled: false,
      mode: "zip",
      files: 0,
      message: "None of those outputs are still on this device.",
    }
  }
  const missing =
    skipped > 0 ? ` ${skipped} output${skipped === 1 ? " was" : "s were"} missing.` : ""
  return {
    ok: true,
    cancelled: false,
    mode: "zip",
    files: zipped,
    message: `${label} ${zipped} ${zipped === 1 ? "file" : "files"} as one ZIP.${missing}`,
  }
}

const deliverZip = async (
  stack: DeliveryStack,
  plan: ReadonlyArray<DeliveryPlanEntry>,
  readOutput: DeliverStackOptions["readOutput"],
  reason?: string,
): Promise<DeliveryResult> => {
  const sources = sourcesOf(plan, readOutput)
  const name = zipNameFor(stack.name)
  const picker = pickerWindow()
  if (typeof picker?.showSaveFilePicker === "function") {
    try {
      const handle = await picker.showSaveFilePicker({
        suggestedName: name,
        types: [
          {
            description: "ZIP archive",
            accept: { "application/zip": [".zip"] },
          },
        ],
      })
      const writable = await handle.createWritable()
      let written: ZipWriteResult
      try {
        written = await streamZip(sources, (chunk) => writable.write(chunk))
        await writable.close()
      } catch (cause) {
        try {
          await writable.close()
        } catch {
          // The original failure is the useful one.
        }
        return {
          ok: false,
          cancelled: false,
          mode: "zip",
          files: 0,
          message:
            cause instanceof Error
              ? cause.message
              : "The ZIP could not be written to the chosen file.",
        }
      }
      const result = zipResult(written.zipped, written.skipped, "Saved")
      return reason === undefined ? result : { ...result, message: `${reason} ${result.message}` }
    } catch (cause) {
      if (isAbort(cause)) {
        return {
          ok: false,
          cancelled: true,
          mode: "zip",
          files: 0,
          message: "The save was cancelled.",
        }
      }
      // A picker that is present but refuses (an insecure context, for
      // example) still gets a normal download below.
    }
  }

  const chunks: Array<BlobPart> = []
  const written = await streamZip(sources, (chunk) => {
    chunks.push(Uint8Array.from(chunk))
  })
  const result = zipResult(written.zipped, written.skipped, "Downloaded")
  if (!result.ok) return result
  const blob = new Blob(chunks, { type: "application/zip" })
  downloadBlob(new File([blob], name, { type: "application/zip" }))
  return reason === undefined ? result : { ...result, message: `${reason} ${result.message}` }
}

const flatName = (path: string, used: Set<string>): string => collisionPath(basename(path), used)

const deliverFiles = async (
  plan: ReadonlyArray<DeliveryPlanEntry>,
  readOutput: DeliverStackOptions["readOutput"],
): Promise<DeliveryResult> => {
  const used = new Set<string>()
  let files = 0
  let missing = 0
  for (const entry of plan) {
    const blob = await readOutput(entry.itemId, entry.outputPath)
    if (blob === null) {
      missing += 1
      continue
    }
    const name = flatName(entry.path, used)
    downloadBlob(new File([blob], name, { type: entry.mime || blob.type }))
    files += 1
  }
  if (files === 0) {
    return {
      ok: false,
      cancelled: false,
      mode: "files",
      files: 0,
      message: "None of those outputs are still on this device.",
    }
  }
  const suffix =
    missing > 0 ? ` ${missing} output${missing === 1 ? " was" : "s were"} missing.` : ""
  return {
    ok: true,
    cancelled: false,
    mode: "files",
    files,
    message: `Downloaded ${files} ${files === 1 ? "file" : "files"} separately.${suffix}`,
  }
}

const deliverDesk = async (
  plan: ReadonlyArray<DeliveryPlanEntry>,
  readOutput: DeliverStackOptions["readOutput"],
): Promise<DeliveryResult> => {
  const { saveDeskFiles } = await import("../deskStore.ts")
  const used = new Set<string>()
  const files: Array<File> = []
  for (const entry of plan) {
    const blob = await readOutput(entry.itemId, entry.outputPath)
    if (blob === null) continue
    files.push(
      new File([blob], flatName(entry.path, used), {
        type: entry.mime || blob.type,
      }),
    )
  }
  if (files.length === 0) {
    return {
      ok: false,
      cancelled: false,
      mode: "desk",
      files: 0,
      message: "None of those outputs are still on this device.",
    }
  }
  const result = await saveDeskFiles(files)
  if (result.error !== null) {
    return {
      ok: false,
      cancelled: false,
      mode: "desk",
      files: 0,
      message: result.error,
    }
  }
  const evicted =
    result.evicted > 0
      ? ` ${result.evicted} older ${result.evicted === 1 ? "file was" : "files were"} removed to make room.`
      : ""
  return {
    ok: true,
    cancelled: false,
    mode: "desk",
    files: result.entries.length,
    message: `Saved ${result.entries.length} ${
      result.entries.length === 1 ? "file" : "files"
    } to the Desk.${evicted}`,
  }
}

const writeFolderFile = async (
  root: DirectoryHandleLike,
  path: string,
  file: File,
): Promise<void> => {
  const segments = path.split("/")
  const name = segments.pop() ?? FALLBACK_NAME
  let directory = root
  for (const segment of segments) {
    directory = await directory.getDirectoryHandle(segment, { create: true })
  }
  const handle = await directory.getFileHandle(name, { create: true })
  const writable = await handle.createWritable()
  try {
    await writable.write(file)
  } finally {
    await writable.close()
  }
}

const deliverFolder = async (
  stack: DeliveryStack,
  plan: ReadonlyArray<DeliveryPlanEntry>,
  readOutput: DeliverStackOptions["readOutput"],
): Promise<DeliveryResult> => {
  const picker = pickerWindow()
  if (typeof picker?.showDirectoryPicker !== "function") {
    return deliverZip(
      stack,
      plan,
      readOutput,
      "Saving to a folder needs a Chromium browser, so it downloaded a ZIP instead.",
    )
  }

  let root: DirectoryHandleLike
  try {
    root = await picker.showDirectoryPicker({ mode: "readwrite" })
  } catch (cause) {
    if (isAbort(cause)) {
      return {
        ok: false,
        cancelled: true,
        mode: "folder",
        files: 0,
        message: "The folder was not chosen.",
      }
    }
    return deliverZip(
      stack,
      plan,
      readOutput,
      "That folder could not be opened, so it downloaded a ZIP instead.",
    )
  }

  let files = 0
  let missing = 0
  let failed = 0
  for (const entry of plan) {
    const blob = await readOutput(entry.itemId, entry.outputPath)
    if (blob === null) {
      missing += 1
      continue
    }
    const file = new File([blob], basename(entry.path), { type: entry.mime || blob.type })
    try {
      await writeFolderFile(root, entry.path, file)
      files += 1
    } catch {
      failed += 1
    }
  }
  if (files === 0) {
    return {
      ok: false,
      cancelled: false,
      mode: "folder",
      files: 0,
      message:
        missing + failed > 0
          ? "The outputs could not be written to that folder."
          : "None of those outputs are still on this device.",
    }
  }
  const notes = [
    missing > 0 ? `${missing} missing` : "",
    failed > 0 ? `${failed} could not be written` : "",
  ].filter((note) => note.length > 0)
  return {
    ok: true,
    cancelled: false,
    mode: "folder",
    files,
    message: `Saved ${files} ${files === 1 ? "file" : "files"} into the chosen folder.${
      notes.length > 0 ? ` ${notes.join(", ")}.` : ""
    }`,
  }
}

/**
 * Deliver every output with one of the four modes. `auto` follows the recipe
 * rule: one output downloads as a file, several make a ZIP.
 */
export const deliverStack = async (
  stack: DeliveryStack,
  requested: DeliveryMode,
  options: DeliverStackOptions,
): Promise<DeliveryResult> => {
  const plan = planStackDelivery(stack, options.now)
  const mode: ConcreteDeliveryMode =
    requested === "auto" ? (plan.length === 1 ? "files" : "zip") : requested
  if (plan.length === 0) {
    return {
      ok: false,
      cancelled: false,
      mode,
      files: 0,
      message: "There are no finished outputs to deliver yet.",
    }
  }
  switch (mode) {
    case "zip":
      return deliverZip(stack, plan, options.readOutput)
    case "files":
      return deliverFiles(plan, options.readOutput)
    case "desk":
      return deliverDesk(plan, options.readOutput)
    case "folder":
      return deliverFolder(stack, plan, options.readOutput)
    default:
      return {
        ok: false,
        cancelled: false,
        mode,
        files: 0,
        message: "There is no delivery mode for this stack.",
      }
  }
}
