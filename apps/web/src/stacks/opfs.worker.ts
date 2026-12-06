/// <reference lib="webworker" />
import type { OpfsRequest, OpfsResponse } from "./opfsProtocol.ts"

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a dedicated worker's global is the worker scope
const scope = self as unknown as DedicatedWorkerGlobalScope

interface SyncAccessHandle {
  readonly getSize: () => number
  readonly read: (buffer: ArrayBufferView, options?: { readonly at?: number }) => number
  readonly write: (buffer: ArrayBufferView, options?: { readonly at?: number }) => number
  readonly truncate: (size: number) => void
  readonly flush: () => void
  readonly close: () => void
}

type SyncFileHandle = FileSystemFileHandle & {
  readonly createSyncAccessHandle?: () => Promise<SyncAccessHandle>
}

const post = (message: OpfsResponse): void => {
  scope.postMessage(message)
}

const segmentsOf = (path: ReadonlyArray<string>): ReadonlyArray<string> => {
  const segments = path.filter((segment) => segment.length > 0)
  if (segments.some((segment) => segment === "." || segment === ".." || segment.includes("/"))) {
    throw new Error("The stack storage path is invalid.")
  }
  return segments
}

const stacksRoot = async (): Promise<FileSystemDirectoryHandle> => {
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle("stacks", { create: true })
}

const directoryFor = async (
  segments: ReadonlyArray<string>,
  create: boolean,
): Promise<FileSystemDirectoryHandle> => {
  let directory = await stacksRoot()
  for (const segment of segments) {
    directory = await directory.getDirectoryHandle(segment, { create })
  }
  return directory
}

const writeWithSyncHandle = async (handle: FileSystemFileHandle, file: Blob): Promise<void> => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- feature-detected worker OPFS method
  const sync = handle as SyncFileHandle
  const create = sync.createSyncAccessHandle
  if (typeof create !== "function") throw new Error("createSyncAccessHandle is unavailable.")
  const access = await create.call(handle)
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    let offset = 0
    while (offset < bytes.byteLength) {
      const written = access.write(bytes.subarray(offset), { at: offset })
      if (written <= 0) throw new Error("The OPFS write made no progress.")
      offset += written
    }
    access.truncate(bytes.byteLength)
    access.flush()
  } finally {
    access.close()
  }
}

const writeWithWritable = async (handle: FileSystemFileHandle, file: Blob): Promise<void> => {
  const writable = await handle.createWritable()
  try {
    await writable.write(file)
  } finally {
    await writable.close()
  }
}

const write = async (request: Extract<OpfsRequest, { op: "write" }>): Promise<void> => {
  const segments = segmentsOf(request.path)
  const name = segments.at(-1)
  if (name === undefined) throw new Error("A stack file needs a name.")
  const directory = await directoryFor(segments.slice(0, -1), true)
  const handle = await directory.getFileHandle(name, { create: true })
  try {
    await writeWithSyncHandle(handle, request.file)
  } catch {
    await writeWithWritable(handle, request.file)
  }
}

const read = async (request: Extract<OpfsRequest, { op: "read" }>): Promise<File | null> => {
  const segments = segmentsOf(request.path)
  const name = segments.at(-1)
  if (name === undefined) return null
  try {
    const directory = await directoryFor(segments.slice(0, -1), false)
    const handle = await directory.getFileHandle(name)
    return await handle.getFile()
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return null
    return null
  }
}

const remove = async (request: Extract<OpfsRequest, { op: "remove" }>): Promise<void> => {
  const segments = segmentsOf(request.path)
  if (segments.length === 0) return
  const name = segments.at(-1)
  if (name === undefined) return
  try {
    const parent = await directoryFor(segments.slice(0, -1), false)
    await parent.removeEntry(name, { recursive: true })
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return
    throw error
  }
}

const has = async (request: Extract<OpfsRequest, { op: "has" }>): Promise<boolean> => {
  const segments = segmentsOf(request.path)
  const name = segments.at(-1)
  if (name === undefined) return false
  try {
    const parent = await directoryFor(segments.slice(0, -1), false)
    await parent.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

scope.onmessage = (event: MessageEvent<OpfsRequest>) => {
  const request = event.data
  void (async () => {
    try {
      switch (request.op) {
        case "write":
          await write(request)
          post({ id: request.id, ok: true })
          return
        case "read": {
          const file = await read(request)
          post(
            file === null
              ? { id: request.id, ok: true }
              : { id: request.id, ok: true, value: file },
          )
          return
        }
        case "remove":
          await remove(request)
          post({ id: request.id, ok: true })
          return
        case "has":
          post({ id: request.id, ok: true, value: await has(request) })
          return
        default: {
          const exhaustive: never = request
          throw new Error(`Unknown OPFS request: ${String(exhaustive)}`)
        }
      }
    } catch (error) {
      post({
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : "The OPFS request failed.",
      })
    }
  })()
}
