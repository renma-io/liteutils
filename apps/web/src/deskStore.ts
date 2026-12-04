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

interface StoredEntry extends DeskEntry {
  readonly blob: Blob
}

const DB_NAME = "liteutils-desk"
const DB_VERSION = 1
const STORE = "files"
const OPFS_DIR = "desk"

const memory = new Map<string, StoredEntry>()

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
    if (typeof navigator === "undefined" || navigator.storage?.getDirectory === undefined) return null
    const root = await navigator.storage.getDirectory()
    return await root.getDirectoryHandle(OPFS_DIR, { create: true })
  } catch {
    return null
  }
}

const opfsWrite = async (id: string, blob: Blob): Promise<void> => {
  try {
    const directory = await opfsDirectory()
    if (directory === null) return
    const handle = await directory.getFileHandle(`${id}.bin`, { create: true })
    const writable = await handle.createWritable()
    await writable.write(blob)
    await writable.close()
  } catch {
    // OPFS is an extra copy; IndexedDB remains the source of truth.
  }
}

const opfsDelete = async (id: string): Promise<void> => {
  try {
    const directory = await opfsDirectory()
    await directory?.removeEntry(`${id}.bin`)
  } catch {
    // Missing files are already deleted.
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

const metaOf = (entry: StoredEntry): DeskEntry => ({
  id: entry.id,
  name: entry.name,
  mime: entry.mime,
  size: entry.size,
  savedAt: entry.savedAt,
  pinned: entry.pinned,
})

export const listDesk = async (): Promise<ReadonlyArray<DeskEntry>> => {
  const stored = await withStore<Array<StoredEntry>>("readonly", (store) => store.getAll())
  const entries = stored ?? [...memory.values()]
  return entries
    .map(metaOf)
    .toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt)
}

export const saveDeskFiles = async (
  files: ReadonlyArray<File>,
): Promise<ReadonlyArray<DeskEntry>> => {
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
    await opfsWrite(entry.id, file)
    saved.push(metaOf(entry))
  }
  return saved
}

export const readDeskFile = async (id: string): Promise<File | null> => {
  const stored = await withStore<StoredEntry | undefined>("readonly", (store) => store.get(id))
  const entry = stored ?? memory.get(id)
  if (entry === undefined) return null
  return new File([entry.blob], entry.name, { type: entry.mime })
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
}

export const setDeskPinned = async (id: string, pinned: boolean): Promise<void> => {
  const stored = await withStore<StoredEntry | undefined>("readonly", (store) => store.get(id))
  const entry = stored ?? memory.get(id)
  if (entry === undefined) return
  const next = { ...entry, pinned }
  memory.set(id, next)
  await withStore("readwrite", (store) => store.put(next))
}

export const clearDesk = async (): Promise<void> => {
  await withStore("readwrite", (store) => store.clear())
  memory.clear()
  await opfsClear()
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
