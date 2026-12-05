import { Schema } from "effect"

/**
 * The Desk is a local shelf. Metadata and a Blob live in IndexedDB; a copy is
 * written to OPFS as well so the desk has a real file-system backing where the
 * browser exposes one. Nothing here ever calls fetch().
 */
export const DeskEntry = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  mime: Schema.String,
  size: Schema.Finite,
  savedAt: Schema.Finite,
  pinned: Schema.Boolean,
})
export type DeskEntry = typeof DeskEntry.Type

export const DESK_QUOTA_BYTES = 512 * 1024 * 1024
export const DESK_EVICT_TARGET_BYTES = Math.floor(DESK_QUOTA_BYTES * 0.2)

export const DeskSaveResult = Schema.Struct({
  entries: Schema.Array(DeskEntry),
  evicted: Schema.Finite,
  error: Schema.NullOr(Schema.String),
})
export type DeskSaveResult = typeof DeskSaveResult.Type

export const DeskEvictResult = Schema.Struct({
  evicted: Schema.Finite,
  freedBytes: Schema.Finite,
  error: Schema.NullOr(Schema.String),
})
export type DeskEvictResult = typeof DeskEvictResult.Type

export const DeskPreviewKind = Schema.Literals(["image", "text", "pdf", "other"])
export type DeskPreviewKind = typeof DeskPreviewKind.Type

export const DeskPreviewResult = Schema.Struct({
  id: Schema.String,
  kind: DeskPreviewKind,
  url: Schema.NullOr(Schema.String),
  text: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
})
export type DeskPreviewResult = typeof DeskPreviewResult.Type

interface StoredEntry extends DeskEntry {
  readonly blob: Blob
}

const DB_NAME = "liteutils-desk"
const DB_VERSION = 1
const STORE = "files"
const OPFS_DIR = "desk"
const PREVIEW_TEXT_LIMIT = 4_000

const memory = new Map<string, StoredEntry>()

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const hasIndexedDb = (): boolean => typeof indexedDB !== "undefined"

const openDb = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (!hasIndexedDb()) {
      resolve(null)
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })

const withStore = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> => {
  const db = await openDb()
  if (db === null) return null
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      transaction.oncomplete = () => db.close()
      transaction.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

const opfsDirectory = async (): Promise<FileSystemDirectoryHandle | null> => {
  try {
    if (typeof navigator === "undefined" || navigator.storage?.getDirectory === undefined)
      return null
    const root = await navigator.storage.getDirectory()
    return await root.getDirectoryHandle(OPFS_DIR, { create: true })
  } catch {
    return null
  }
}

const opfsWriteMeta = async (entry: StoredEntry): Promise<void> => {
  try {
    const directory = await opfsDirectory()
    if (directory === null) return
    const metaHandle = await directory.getFileHandle(`${entry.id}.meta.json`, { create: true })
    const metaWritable = await metaHandle.createWritable()
    await metaWritable.write(JSON.stringify(metaOf(entry)))
    await metaWritable.close()
  } catch {
    // Metadata is a best-effort hint for recovery; the binary is the mirror.
  }
}

const opfsWrite = async (entry: StoredEntry): Promise<void> => {
  try {
    const directory = await opfsDirectory()
    if (directory === null) return
    const handle = await directory.getFileHandle(`${entry.id}.bin`, { create: true })
    const writable = await handle.createWritable()
    await writable.write(entry.blob)
    await writable.close()
  } catch {
    // OPFS is an extra copy; IndexedDB remains the source of truth.
  }
  await opfsWriteMeta(entry)
}

const opfsDelete = async (id: string): Promise<void> => {
  try {
    const directory = await opfsDirectory()
    if (directory === null) return
    try {
      await directory.removeEntry(`${id}.bin`)
    } catch {
      // The file was already gone.
    }
    try {
      await directory.removeEntry(`${id}.meta.json`)
    } catch {
      // The hint was already gone.
    }
  } catch {
    // Nothing to delete.
  }
}

const opfsClear = async (): Promise<void> => {
  try {
    const root = await navigator.storage.getDirectory()
    await root.removeEntry(OPFS_DIR, { recursive: true })
  } catch {
    // Nothing to clear.
  }
}

const metaFromOpfs = async (
  directory: FileSystemDirectoryHandle,
  id: string,
): Promise<{ name: string; mime: string } | null> => {
  try {
    const handle = await directory.getFileHandle(`${id}.meta.json`)
    const value: unknown = JSON.parse(await (await handle.getFile()).text())
    if (typeof value !== "object" || value === null) return null
    const record = value as Record<string, unknown>
    const name = record["name"]
    const mime = record["mime"]
    return typeof name === "string" &&
      name.length > 0 &&
      typeof mime === "string" &&
      mime.length > 0
      ? { name, mime }
      : null
  } catch {
    return null
  }
}

/**
 * Recover a file from the OPFS mirror when IndexedDB has no record for it.
 * IndexedDB stays authoritative: this only runs after an IDB/memory miss.
 * The metadata sidecar is best-effort, so a missing sidecar yields a generic
 * but safe name with the binary's own MIME type.
 */
const opfsRead = async (id: string): Promise<File | null> => {
  try {
    const directory = await opfsDirectory()
    if (directory === null) return null
    const handle = await directory.getFileHandle(`${id}.bin`)
    const file = await handle.getFile()
    const meta = await metaFromOpfs(directory, id)
    return new File([file], meta?.name ?? `desk-${id}`, {
      type: meta?.mime ?? (file.type.length > 0 ? file.type : "application/octet-stream"),
    })
  } catch {
    return null
  }
}

const metaOf = (entry: StoredEntry): DeskEntry => ({
  id: entry.id,
  name: entry.name,
  mime: entry.mime,
  size: entry.size,
  savedAt: entry.savedAt,
  pinned: entry.pinned,
})

/**
 * Pure quota planner: decide which oldest unpinned entries must go before a
 * batch can be written. If the batch still cannot fit, `error` is set and the
 * caller must save nothing (the plan never partially evicts in that case).
 */
export const planDeskSave = (
  existing: ReadonlyArray<DeskEntry>,
  incomingBytes: number,
  quota: number = DESK_QUOTA_BYTES,
): { evicted: ReadonlyArray<DeskEntry>; error: string | null } => {
  const used = existing.reduce((total, entry) => total + Math.max(0, entry.size), 0)
  const incoming = Math.max(0, incomingBytes)
  if (used + incoming <= quota) return { evicted: [], error: null }
  if (incoming > quota) {
    return {
      evicted: [],
      error: `These files need ${formatBytes(incoming)}, more than the Desk's ${formatBytes(quota)} budget. Nothing was saved.`,
    }
  }
  const candidates = existing
    .filter((entry) => !entry.pinned)
    .toSorted((a, b) => a.savedAt - b.savedAt)
  const evicted: Array<DeskEntry> = []
  let remaining = used
  for (const candidate of candidates) {
    if (remaining + incoming <= quota) break
    evicted.push(candidate)
    remaining = Math.max(0, remaining - candidate.size)
  }
  if (remaining + incoming > quota) {
    return {
      evicted: [],
      error: `The Desk is ${formatBytes(used)} full and these files add ${formatBytes(incoming)} against a ${formatBytes(quota)} budget. Even removing every unpinned file would not make room, so nothing was saved.`,
    }
  }
  return { evicted, error: null }
}

/**
 * Serialize shelf mutations so two saves cannot both observe the same free
 * space and push the Desk over quota.
 */
let deskQueue: Promise<void> = Promise.resolve()
const withDeskLock = <T>(task: () => Promise<T>): Promise<T> => {
  const result = deskQueue.then(task, task)
  deskQueue = result.then(
    () => undefined,
    () => undefined,
  )
  return result
}

let persistenceRequested = false
/** Best-effort: ask the browser to exempt the origin from cache eviction. */
const requestPersistentStorage = async (): Promise<void> => {
  if (persistenceRequested) return
  persistenceRequested = true
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist !== undefined) {
      await navigator.storage.persist()
    }
  } catch {
    // Persistence is a hint, not a requirement for a local shelf.
  }
}

export const listDesk = async (): Promise<ReadonlyArray<DeskEntry>> => {
  const stored = await withStore<Array<StoredEntry>>("readonly", (store) => store.getAll())
  const entries = stored ?? [...memory.values()]
  return entries
    .map(metaOf)
    .toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt)
}

export const saveDeskFiles = (files: ReadonlyArray<File>): Promise<DeskSaveResult> =>
  withDeskLock(async () => {
    const incomingBytes = files.reduce((total, file) => total + Math.max(0, file.size), 0)
    const existing = await listDesk()
    const plan = planDeskSave(existing, incomingBytes)
    if (plan.error !== null) return { entries: [], evicted: 0, error: plan.error }

    for (const entry of plan.evicted) {
      await deleteDeskEntry(entry.id)
    }
    await requestPersistentStorage()

    const saved: Array<DeskEntry> = []
    for (const file of files) {
      const entry: StoredEntry = {
        id: crypto.randomUUID(),
        name: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
        savedAt: Date.now(),
        pinned: false,
        blob: file,
      }
      memory.set(entry.id, entry)
      const result = await withStore<IDBValidKey>("readwrite", (store) => store.put(entry))
      if (result !== null) memory.delete(entry.id)
      await opfsWrite(entry)
      saved.push(metaOf(entry))
    }
    return { entries: saved, evicted: plan.evicted.length, error: null }
  })

/** Remove the oldest unpinned entries until `targetBytes` is free (or none remain). */
export const evictOldestDeskEntries = (
  targetBytes: number = DESK_EVICT_TARGET_BYTES,
): Promise<DeskEvictResult> =>
  withDeskLock(async () => {
    try {
      const entries = await listDesk()
      const candidates = entries
        .filter((entry) => !entry.pinned)
        .toSorted((a, b) => a.savedAt - b.savedAt)
      const target = Math.max(0, targetBytes)
      let freedBytes = 0
      let evicted = 0
      for (const candidate of candidates) {
        if (freedBytes >= target) break
        await deleteDeskEntry(candidate.id)
        freedBytes += Math.max(0, candidate.size)
        evicted += 1
      }
      return { evicted, freedBytes, error: null }
    } catch {
      return {
        evicted: 0,
        freedBytes: 0,
        error: "The oldest files could not be removed from the Desk. Nothing changed.",
      }
    }
  })

export const readDeskFile = async (id: string): Promise<File | null> => {
  const stored = await withStore<StoredEntry | undefined>("readonly", (store) => store.get(id))
  const entry = stored ?? memory.get(id)
  if (entry !== undefined) {
    return new File([entry.blob], entry.name, { type: entry.mime })
  }
  return opfsRead(id)
}

export const deleteDeskEntry = async (id: string): Promise<void> => {
  await withStore("readwrite", (store) => store.delete(id))
  memory.delete(id)
  await opfsDelete(id)
}

export const renameDeskEntry = async (id: string, name: string): Promise<void> => {
  const stored = await withStore<StoredEntry | undefined>("readonly", (store) => store.get(id))
  const entry = stored ?? memory.get(id)
  if (entry === undefined) return
  const next = { ...entry, name: name.trim().length === 0 ? entry.name : name.trim() }
  memory.set(id, next)
  await withStore("readwrite", (store) => store.put(next))
  await opfsWriteMeta(next)
}

export const setDeskPinned = async (id: string, pinned: boolean): Promise<void> => {
  const stored = await withStore<StoredEntry | undefined>("readonly", (store) => store.get(id))
  const entry = stored ?? memory.get(id)
  if (entry === undefined) return
  const next = { ...entry, pinned }
  memory.set(id, next)
  await withStore("readwrite", (store) => store.put(next))
  await opfsWriteMeta(next)
}

export const clearDesk = async (): Promise<void> => {
  await withStore("readwrite", (store) => store.clear())
  memory.clear()
  await opfsClear()
}

const previewUrls = new Map<string, string>()

const releasePreviewUrlFor = (id: string): void => {
  const url = previewUrls.get(id)
  if (url === undefined) return
  previewUrls.delete(id)
  try {
    URL.revokeObjectURL(url)
  } catch {
    // Already revoked or the object URL API is unavailable.
  }
}

/** Revoke a preview URL shown by the Desk; safe to call with null or twice. */
export const releaseDeskPreviewUrl = (url: string | null): void => {
  if (url === null) return
  try {
    URL.revokeObjectURL(url)
  } catch {
    // Already revoked or the object URL API is unavailable.
  }
  for (const [id, value] of previewUrls) {
    if (value === url) previewUrls.delete(id)
  }
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/i
const TEXT_EXTENSIONS =
  /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|yaml|yml|toml|log|ini|cfg|conf|html?|css|js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|c|h|cpp|sh|sql)$/i
const TEXT_MIME =
  /^(text\/|application\/(json|xml|javascript|x-javascript|yaml|toml|rtf|sql|x-sh|x-python|x-httpd-php))/

const previewKindOf = (file: File): DeskPreviewKind => {
  if (file.type.startsWith("image/") || IMAGE_EXTENSIONS.test(file.name)) return "image"
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf"
  if (TEXT_MIME.test(file.type) || TEXT_EXTENSIONS.test(file.name)) return "text"
  return "other"
}

/** Build a serializable preview for the Desk UI; object URLs stay in memory. */
export const previewDeskFile = async (id: string): Promise<DeskPreviewResult> => {
  const file = await readDeskFile(id)
  if (file === null) {
    return {
      id,
      kind: "other",
      url: null,
      text: null,
      error: "That file is no longer on the Desk.",
    }
  }
  const kind = previewKindOf(file)
  if (kind === "text") {
    try {
      const text = await file.slice(0, PREVIEW_TEXT_LIMIT * 3).text()
      return {
        id,
        kind,
        url: null,
        text: text.length > PREVIEW_TEXT_LIMIT ? `${text.slice(0, PREVIEW_TEXT_LIMIT)}\n…` : text,
        error: null,
      }
    } catch {
      return {
        id,
        kind,
        url: null,
        text: null,
        error: "This text file could not be read for preview.",
      }
    }
  }
  try {
    const url = URL.createObjectURL(file)
    releasePreviewUrlFor(id)
    previewUrls.set(id, url)
    return { id, kind, url, text: null, error: null }
  } catch {
    return {
      id,
      kind,
      url: null,
      text: null,
      error: "This file type could not be previewed in the browser.",
    }
  }
}

export const downloadDeskFile = async (id: string): Promise<boolean> => {
  const file = await readDeskFile(id)
  if (file === null) return false
  const url = URL.createObjectURL(file)
  triggerDownload(url, file.name)
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

export const triggerDownload = (url: string, name: string): void => {
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = name
  anchor.rel = "noopener"
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}
