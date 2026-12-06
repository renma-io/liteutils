import { Effect } from "effect"
import type { OpfsResponse } from "./opfsProtocol.ts"

export const STACKS_DB_NAME = "liteutils-stacks"
export const STACKS_DB_VERSION = 1
export const STACKS_STORE = "stacks"
export const STACK_FILES_STORE = "files"

const pathKey = (path: ReadonlyArray<string>): string =>
  path.filter((part) => part.length > 0).join("/")

const openDatabase = (factory: IDBFactory, name: string): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = factory.open(name, STACKS_DB_VERSION)
    } catch {
      resolve(null)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STACKS_STORE)) {
        db.createObjectStore(STACKS_STORE, { keyPath: "id" })
      }
      if (!db.objectStoreNames.contains(STACK_FILES_STORE)) {
        db.createObjectStore(STACK_FILES_STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })

const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("The IndexedDB request failed."))
  })

/**
 * The IndexedDB side of stack storage. Records live in `stacks`; the fallback
 * file blobs live in `files`, keyed by their slash-joined relative path.
 */
export interface StackDb {
  readonly loadRecords: () => Promise<ReadonlyArray<unknown>>
  readonly putRecords: (records: ReadonlyArray<unknown>) => Promise<void>
  readonly deleteRecord: (stackId: string) => Promise<void>
  readonly putFile: (path: ReadonlyArray<string>, file: Blob) => Promise<void>
  readonly getFile: (path: ReadonlyArray<string>) => Promise<File | null>
  readonly deletePrefix: (path: ReadonlyArray<string>) => Promise<void>
  readonly close: () => void
}

export const makeStackDb = (
  factory: IDBFactory | null,
  name: string = STACKS_DB_NAME,
): StackDb | null => {
  if (factory === null) return null
  let opening: Promise<IDBDatabase | null> | null = null
  let connection: IDBDatabase | null = null

  const db = async (): Promise<IDBDatabase | null> => {
    if (opening === null) {
      opening = openDatabase(factory, name).then((value) => {
        connection = value
        return value
      })
    }
    return opening
  }

  const transaction = async <T>(
    mode: IDBTransactionMode,
    stores: ReadonlyArray<string>,
    action: (transaction: IDBTransaction) => Promise<T>,
  ): Promise<T | null> => {
    const database = await db()
    if (database === null) return null
    return new Promise((resolve) => {
      try {
        const tx = database.transaction(stores, mode)
        tx.onerror = () => resolve(null)
        tx.onabort = () => resolve(null)
        void action(tx)
          .then((value) => resolve(value))
          .catch(() => resolve(null))
      } catch {
        resolve(null)
      }
    })
  }

  return {
    loadRecords: async () => {
      const result = await transaction("readonly", [STACKS_STORE], (tx) =>
        requestResult<unknown[]>(tx.objectStore(STACKS_STORE).getAll()),
      )
      return result ?? []
    },
    putRecords: async (records) => {
      const result = await transaction("readwrite", [STACKS_STORE], async (tx) => {
        const store = tx.objectStore(STACKS_STORE)
        for (const record of records) store.put(record)
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error ?? new Error("The stack record write failed."))
          tx.onabort = () => reject(tx.error ?? new Error("The stack record write aborted."))
        })
        return undefined
      })
      if (result === null) throw new Error("The stack records could not be written.")
    },
    deleteRecord: async (stackId) => {
      await transaction("readwrite", [STACKS_STORE], (tx) =>
        requestResult(tx.objectStore(STACKS_STORE).delete(stackId)),
      )
    },
    putFile: async (path, file) => {
      await transaction("readwrite", [STACK_FILES_STORE], (tx) =>
        requestResult(tx.objectStore(STACK_FILES_STORE).put(file, pathKey(path))),
      )
    },
    getFile: async (path) => {
      const result = await transaction("readonly", [STACK_FILES_STORE], (tx) =>
        requestResult<unknown>(tx.objectStore(STACK_FILES_STORE).get(pathKey(path))),
      )
      if (result === null || result === undefined) return null
      if (typeof File !== "undefined" && result instanceof File) return result
      if (result instanceof Blob)
        return new File([result], pathKey(path).split("/").at(-1) ?? "file")
      return null
    },
    deletePrefix: async (path) => {
      const prefix = pathKey(path)
      await transaction("readwrite", [STACK_FILES_STORE], async (tx) => {
        const store = tx.objectStore(STACK_FILES_STORE)
        const keys = await requestResult<IDBValidKey[]>(store.getAllKeys())
        for (const key of keys) {
          if (typeof key !== "string") continue
          if (key === prefix || key.startsWith(`${prefix}/`)) store.delete(key)
        }
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error ?? new Error("The stack file delete failed."))
          tx.onabort = () => reject(tx.error ?? new Error("The stack file delete aborted."))
        })
        return undefined
      })
    },
    close: () => {
      connection?.close()
      connection = null
      opening = null
    },
  }
}

/** A place to put stack inputs and outputs, below the `stacks/` namespace. */
export interface StackFiles {
  readonly label: "opfs" | "indexeddb" | "memory"
  readonly write: (path: ReadonlyArray<string>, file: Blob) => Effect.Effect<void>
  readonly read: (path: ReadonlyArray<string>) => Effect.Effect<File | null>
  readonly remove: (path: ReadonlyArray<string>) => Effect.Effect<void>
}

const memoryFiles = (): StackFiles => {
  const files = new Map<string, File>()
  return {
    label: "memory",
    write: (path, file) =>
      Effect.sync(() => {
        files.set(
          pathKey(path),
          new File([file], path.at(-1) ?? "file", {
            type: file.type || "application/octet-stream",
          }),
        )
      }),
    read: (path) => Effect.sync(() => files.get(pathKey(path)) ?? null),
    remove: (path) =>
      Effect.sync(() => {
        const prefix = pathKey(path)
        for (const key of files.keys()) {
          if (key === prefix || key.startsWith(`${prefix}/`)) files.delete(key)
        }
      }),
  }
}

const idbFiles = (db: StackDb): StackFiles => ({
  label: "indexeddb",
  write: (path, file) => Effect.promise(() => db.putFile(path, file)),
  read: (path) =>
    Effect.promise(async () => {
      try {
        return await db.getFile(path)
      } catch {
        return null
      }
    }),
  remove: (path) =>
    Effect.promise(async () => {
      try {
        await db.deletePrefix(path)
      } catch {
        // Already gone or unavailable.
      }
    }),
})

const openOpfsDirectory = async (
  path: ReadonlyArray<string>,
  create: boolean,
): Promise<FileSystemDirectoryHandle> => {
  const root = await navigator.storage.getDirectory()
  let directory = await root.getDirectoryHandle("stacks", { create })
  for (const segment of path) {
    directory = await directory.getDirectoryHandle(segment, { create })
  }
  return directory
}

const mainWrite = async (path: ReadonlyArray<string>, file: Blob): Promise<void> => {
  const name = path.at(-1)
  if (name === undefined) throw new Error("A stack file needs a name.")
  const directory = await openOpfsDirectory(path.slice(0, -1), true)
  const handle = await directory.getFileHandle(name, { create: true })
  const writable = await handle.createWritable()
  try {
    await writable.write(file)
  } finally {
    await writable.close()
  }
}

const mainRead = async (path: ReadonlyArray<string>): Promise<File | null> => {
  const name = path.at(-1)
  if (name === undefined) return null
  try {
    const directory = await openOpfsDirectory(path.slice(0, -1), false)
    return await (await directory.getFileHandle(name)).getFile()
  } catch {
    return null
  }
}

const mainRemove = async (path: ReadonlyArray<string>): Promise<void> => {
  if (path.length === 0) return
  const name = path.at(-1)
  if (name === undefined) return
  try {
    const parent = await openOpfsDirectory(path.slice(0, -1), false)
    await parent.removeEntry(name, { recursive: true })
  } catch {
    // Already gone.
  }
}

interface Pending {
  readonly resolve: (value: File | boolean | undefined) => void
  readonly reject: (error: Error) => void
}

interface WorkerAdapter {
  readonly worker: Worker
  readonly pending: Map<number, Pending>
  nextId: number
}

const makeWorkerAdapter = (): WorkerAdapter | null => {
  if (typeof Worker === "undefined") return null
  try {
    const worker = new Worker(new URL("./opfs.worker.ts", import.meta.url), { type: "module" })
    const pending = new Map<number, Pending>()
    worker.onmessage = (event: MessageEvent<OpfsResponse>) => {
      const message = event.data
      const entry = pending.get(message.id)
      if (entry === undefined) return
      pending.delete(message.id)
      if (message.ok) {
        entry.resolve(message.value)
        return
      }
      entry.reject(new Error(message.error))
    }
    worker.onerror = () => {
      for (const entry of pending.values()) entry.reject(new Error("The OPFS worker crashed."))
      pending.clear()
    }
    return { worker, pending, nextId: 1 }
  } catch {
    return null
  }
}

const mainOp = async (
  op: "write" | "read" | "remove",
  path: ReadonlyArray<string>,
  file?: Blob,
): Promise<File | boolean | undefined> => {
  if (op === "write" && file !== undefined) {
    await mainWrite(path, file)
    return undefined
  }
  if (op === "read") {
    const read = await mainRead(path)
    return read ?? undefined
  }
  await mainRemove(path)
  return undefined
}

const opfsFiles = (): StackFiles => {
  let adapter: WorkerAdapter | null = makeWorkerAdapter()

  const request = async (
    op: "write" | "read" | "remove",
    path: ReadonlyArray<string>,
    file?: Blob,
  ): Promise<File | boolean | undefined> => {
    const current = adapter
    if (current === null) return mainOp(op, path, file)
    const id = current.nextId
    current.nextId += 1
    try {
      return await new Promise<File | boolean | undefined>((resolve, reject) => {
        current.pending.set(id, { resolve, reject })
        current.worker.postMessage({
          id,
          op,
          path,
          ...(file === undefined ? {} : { file }),
        })
      })
    } catch {
      adapter = null
      // The worker path is an optimization; retry the same operation on the
      // main thread with `createWritable` before giving up.
      return mainOp(op, path, file)
    }
  }

  return {
    label: "opfs",
    write: (path, file) =>
      Effect.promise(async () => {
        await request("write", path, file)
      }),
    read: (path) =>
      Effect.promise(async () => {
        const value = await request("read", path)
        return value instanceof File ? value : null
      }),
    remove: (path) =>
      Effect.promise(async () => {
        await request("remove", path)
      }),
  }
}

/** OPFS first, IndexedDB Blobs second, memory last (ADR 0011 / spike 0.5). */
export const makeStackFiles = (db: StackDb | null): StackFiles => {
  const hasOpfs =
    typeof navigator !== "undefined" && typeof navigator.storage?.getDirectory === "function"
  if (hasOpfs) return opfsFiles()
  if (db !== null) return idbFiles(db)
  return memoryFiles()
}

export const makeMemoryStackFiles = (): StackFiles => memoryFiles()
