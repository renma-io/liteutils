import { Cause, Effect, Layer, Schema } from "effect"
import {
  StackRecord,
  StackStore,
  type StackItem,
  type StackOutput,
  type StackOutputFile,
  type StackStoreApi,
} from "@liteutils/machines"
import {
  STACKS_DB_NAME,
  makeMemoryStackFiles,
  makeStackDb,
  makeStackFiles,
  type StackFiles,
} from "./stackFiles.ts"

export interface NewStackItem {
  readonly id: string
  readonly path: string
  readonly file: File
}

export interface CreateStackInput {
  readonly id?: string
  readonly name: string
  readonly source: StackRecord["source"]
  readonly delivery: StackRecord["delivery"]
  readonly fanIn?: StackRecord["fanIn"]
  readonly createdAt?: number
  readonly items: ReadonlyArray<NewStackItem>
  /**
   * `files` writes inputs and metadata to storage. `memory` keeps everything
   * in this tab and is the "run without keeping files" choice.
   */
  readonly storage?: "files" | "memory"
}

export interface StackPreflight {
  readonly allowed: boolean
  readonly requiredBytes: number
  readonly availableBytes: number | null
  readonly quotaBytes: number | null
  readonly usageBytes: number | null
}

export type CreateStackResult =
  | {
      readonly type: "created"
      readonly stack: StackRecord
      readonly storage: "opfs" | "indexeddb" | "memory"
    }
  | {
      readonly type: "quota"
      readonly requiredBytes: number
      readonly availableBytes: number
      readonly quotaBytes: number
      readonly usageBytes: number
    }
  | { readonly type: "error"; readonly message: string }

export interface StackStoreDeps {
  readonly indexedDb?: IDBFactory | null
  readonly files?: StackFiles
  readonly estimate?: () => Promise<StorageEstimate | null>
  readonly persist?: () => Promise<boolean>
  readonly now?: () => number
  readonly saveDelayMs?: number
  readonly schedule?: (callback: () => void, delayMs: number) => unknown
  readonly cancelSchedule?: (handle: unknown) => void
  readonly dbName?: string
}

export interface StackStoreHandle extends StackStoreApi {
  readonly createStack: (input: CreateStackInput) => Effect.Effect<CreateStackResult>
  readonly list: Effect.Effect<ReadonlyArray<StackRecord>>
  readonly get: (stackId: string) => Effect.Effect<StackRecord | null>
  readonly preflight: (inputBytes: number) => Effect.Effect<StackPreflight>
  readonly readOutput: (stackId: string, itemId: string, path: string) => Effect.Effect<File | null>
  readonly estimate: Effect.Effect<StorageEstimate | null>
  readonly flush: Effect.Effect<void>
  readonly close: Effect.Effect<void>
}

const MIME_FOR_EXTENSION: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  zip: "application/zip",
  csv: "text/csv",
  json: "application/json",
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  xml: "application/xml",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  wav: "audio/wav",
  webm: "video/webm",
}

const mimeForPath = (path: string): string => {
  const name = path.split("/").at(-1) ?? path
  const dot = name.lastIndexOf(".")
  if (dot < 0) return ""
  return MIME_FOR_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? ""
}

const basename = (path: string): string => path.split("/").at(-1) ?? path

const cleanSegments = (path: string): ReadonlyArray<string> => {
  const segments = path
    .replaceAll("\\", "/")
    .split("/")
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
  return segments.length > 0 ? segments : ["output.bin"]
}

const decodeRecord = (value: unknown): StackRecord | null => {
  try {
    return Schema.decodeUnknownSync(StackRecord)(value)
  } catch {
    return null
  }
}

const defaultEstimate = async (): Promise<StorageEstimate | null> => {
  if (typeof navigator === "undefined" || navigator.storage?.estimate === undefined) return null
  try {
    return await navigator.storage.estimate()
  } catch {
    return null
  }
}

const defaultPersist = async (): Promise<boolean> => {
  if (typeof navigator === "undefined" || navigator.storage?.persist === undefined) return false
  try {
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

/**
 * IndexedDB metadata plus OPFS files, with the fallbacks chosen in spike 0.5.
 * `save` is deliberately synchronous: it updates memory and schedules a
 * batched write, so progress ticks never delay the queue.
 */
export const makeStackStore = (deps: StackStoreDeps = {}): StackStoreHandle => {
  const factory =
    deps.indexedDb === undefined
      ? typeof indexedDB === "undefined"
        ? null
        : indexedDB
      : deps.indexedDb
  const db = makeStackDb(factory, deps.dbName ?? STACKS_DB_NAME)
  const memoryFiles = makeMemoryStackFiles()
  const files = deps.files ?? (db === null ? memoryFiles : makeStackFiles(db))
  const estimateStorage = deps.estimate ?? defaultEstimate
  const persistStorage = deps.persist ?? defaultPersist
  const now = deps.now ?? Date.now
  const saveDelayMs = Math.max(0, deps.saveDelayMs ?? 500)
  const schedule =
    deps.schedule ??
    ((callback: () => void, delayMs: number) => globalThis.setTimeout(callback, delayMs))
  const cancelSchedule =
    deps.cancelSchedule ??
    ((handle: unknown) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- setTimeout handle
      globalThis.clearTimeout(handle as Parameters<typeof clearTimeout>[0])
    })

  let records = new Map<string, StackRecord>()
  const memoryOnly = new Set<string>()
  const dirty = new Set<string>()
  let timer: unknown = null
  let loaded: Promise<void> | null = null
  let chain: Promise<void> = Promise.resolve()

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = chain.then(task, task)
    chain = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  const filesFor = (stackId: string): StackFiles => (memoryOnly.has(stackId) ? memoryFiles : files)

  const cancelTimer = (): void => {
    if (timer === null) return
    cancelSchedule(timer)
    timer = null
  }

  const flushNow = async (): Promise<void> => {
    cancelTimer()
    const ids = [...dirty]
    dirty.clear()
    if (db === null || ids.length === 0) return
    const values = ids.flatMap((id) => {
      const record = records.get(id)
      return record === undefined ? [] : [record]
    })
    if (values.length === 0) return
    try {
      await enqueue(() => db.putRecords(values))
    } catch {
      for (const id of ids) if (records.has(id) && !memoryOnly.has(id)) dirty.add(id)
      if (timer === null) timer = schedule(() => void flushNow(), saveDelayMs)
    }
  }

  const scheduleFlush = (): void => {
    if (timer !== null) return
    timer = schedule(() => {
      timer = null
      void flushNow()
    }, saveDelayMs)
  }

  const loadRecords = async (): Promise<void> => {
    await flushNow()
    if (db === null) return
    const values = await db.loadRecords()
    const next = new Map<string, StackRecord>()
    for (const value of values) {
      const record = decodeRecord(value)
      if (record !== null) next.set(record.id, record)
    }
    records = next
  }

  const ensureLoaded = async (): Promise<void> => {
    if (loaded === null) loaded = loadRecords()
    await loaded
  }

  const removeNow = async (stackId: string): Promise<void> => {
    records.delete(stackId)
    memoryOnly.delete(stackId)
    dirty.delete(stackId)
    if (db !== null) await enqueue(() => db.deleteRecord(stackId))
    await Effect.runPromise(files.remove([stackId]))
    await Effect.runPromise(memoryFiles.remove([stackId]))
  }

  const preflightEffect = (inputBytes: number): Effect.Effect<StackPreflight> =>
    Effect.gen(function* () {
      const required = Math.max(0, inputBytes) * 2
      const estimate = yield* Effect.promise(async () => {
        try {
          return await estimateStorage()
        } catch {
          return null
        }
      })
      const quota = estimate?.quota ?? null
      const usage = estimate?.usage ?? null
      if (quota === null || usage === null || quota <= 0) {
        return {
          allowed: true,
          requiredBytes: required,
          availableBytes: null,
          quotaBytes: quota,
          usageBytes: usage,
        }
      }
      const available = Math.max(0, quota - usage)
      return {
        allowed: required <= available,
        requiredBytes: required,
        availableBytes: available,
        quotaBytes: quota,
        usageBytes: usage,
      }
    })

  const createStack = (input: CreateStackInput): Effect.Effect<CreateStackResult> =>
    Effect.gen(function* () {
      yield* Effect.promise(() => ensureLoaded())
      const id = input.id ?? crypto.randomUUID()
      const totalBytes = input.items.reduce((total, item) => total + Math.max(0, item.file.size), 0)
      const wantsFiles = (input.storage ?? "files") === "files"
      const canPersist = wantsFiles && db !== null
      if (wantsFiles) {
        const check = yield* preflightEffect(totalBytes)
        if (!check.allowed) {
          return {
            type: "quota" as const,
            requiredBytes: check.requiredBytes,
            availableBytes: check.availableBytes ?? 0,
            quotaBytes: check.quotaBytes ?? 0,
            usageBytes: check.usageBytes ?? 0,
          }
        }
        if (canPersist) {
          yield* Effect.promise(async () => {
            try {
              return await persistStorage()
            } catch {
              return false
            }
          })
        }
      }
      if (!canPersist) memoryOnly.add(id)
      const items: ReadonlyArray<StackItem> = input.items.map((item) => ({
        id: item.id,
        path: item.path,
        size: item.file.size,
        status: "queued",
        step: 0,
        pct: 0,
        outputs: [],
      }))
      const stack: StackRecord = {
        id,
        name: input.name,
        source: input.source,
        delivery: input.delivery,
        fanIn: input.fanIn ?? "stop",
        status: "running",
        createdAt: input.createdAt ?? now(),
        items,
      }
      const target = filesFor(id)
      yield* Effect.forEach(input.items, (item) => target.write([id, "in", item.id], item.file), {
        concurrency: 1,
      })
      records.set(id, stack)
      if (canPersist) {
        yield* Effect.promise(() => enqueue(() => db.putRecords([stack])))
      }
      return {
        type: "created" as const,
        stack,
        storage: canPersist ? files.label : "memory",
      }
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.succeed({ type: "error" as const, message: Cause.pretty(cause) }),
      ),
    )

  const load = Effect.promise(async () => {
    await ensureLoaded()
    return [...records.values()]
  })

  const list = Effect.promise(async () => {
    await ensureLoaded()
    await flushNow()
    return [...records.values()].toSorted(
      (left, right) => right.createdAt - left.createdAt || left.id.localeCompare(right.id),
    )
  })

  const readInput = (stackId: string, itemId: string, path: string): Effect.Effect<File | null> =>
    filesFor(stackId)
      .read([stackId, "in", itemId])
      .pipe(
        Effect.map((file) =>
          file === null
            ? null
            : new File([file], basename(path), {
                type: file.type || mimeForPath(path) || "application/octet-stream",
              }),
        ),
      )

  const writeOutputs = (
    stackId: string,
    itemId: string,
    outputs: ReadonlyArray<StackOutputFile>,
  ): Effect.Effect<ReadonlyArray<StackOutput>> =>
    Effect.gen(function* () {
      const target = filesFor(stackId)
      const written: Array<StackOutput> = []
      for (const output of outputs) {
        const segments = cleanSegments(output.path)
        yield* target.write([stackId, "out", itemId, ...segments], output.file)
        written.push({
          path: segments.join("/"),
          size: output.file.size,
          mime: output.file.type || mimeForPath(segments.join("/")) || "application/octet-stream",
        })
      }
      return written
    })

  const pruneInputs = (
    stack: StackRecord,
    keepItemIds: ReadonlyArray<string>,
  ): Effect.Effect<void> =>
    Effect.gen(function* () {
      const keep = new Set(keepItemIds)
      const target = filesFor(stack.id)
      for (const item of stack.items) {
        if (keep.has(item.id)) continue
        yield* target.remove([stack.id, "in", item.id])
      }
    })

  const cleanup = (at: number, retentionMs: number): Effect.Effect<ReadonlyArray<string>> =>
    Effect.gen(function* () {
      yield* Effect.promise(() => ensureLoaded())
      yield* Effect.promise(() => flushNow())
      const expired = [...records.values()]
        .filter((record) => record.settledAt !== undefined && at - record.settledAt >= retentionMs)
        .map((record) => record.id)
      for (const id of expired) yield* Effect.promise(() => removeNow(id))
      return expired
    })

  const api: StackStoreApi = {
    load,
    save: (record) =>
      Effect.sync(() => {
        records.set(record.id, record)
        if (memoryOnly.has(record.id)) return
        dirty.add(record.id)
        scheduleFlush()
      }),
    remove: (stackId) => Effect.promise(() => removeNow(stackId)),
    readInput,
    writeOutputs,
    pruneInputs,
    cleanup,
  }

  return {
    ...api,
    createStack,
    list,
    get: (stackId) =>
      Effect.promise(async () => {
        await ensureLoaded()
        await flushNow()
        return records.get(stackId) ?? null
      }),
    preflight: preflightEffect,
    readOutput: (stackId, itemId, path) =>
      filesFor(stackId).read([stackId, "out", itemId, ...cleanSegments(path)]),
    estimate: Effect.promise(async () => {
      try {
        return await estimateStorage()
      } catch {
        return null
      }
    }),
    flush: Effect.promise(() => flushNow()),
    close: Effect.promise(async () => {
      await flushNow()
      db?.close()
    }),
  }
}

export const stackStore = makeStackStore()

export const stackStoreLayer = Layer.succeed(StackStore, stackStore)
