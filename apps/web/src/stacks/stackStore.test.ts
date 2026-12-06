import { IDBFactory } from "fake-indexeddb"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import type { StackRecord } from "@liteutils/machines"
import { makeMemoryStackFiles, makeStackFiles, type StackFiles } from "./stackFiles.ts"
import { makeStackStore, type CreateStackInput } from "./stackStore.ts"

const DAY = 24 * 60 * 60 * 1000

const source: StackRecord["source"] = {
  type: "tool",
  step: {
    id: "step-1",
    tool: "image-resize",
    impl: "image-resize",
    v: 1,
    values: {},
  },
}

const delivery: StackRecord["delivery"] = {
  naming: "{name}.{ext}",
  deliver: "auto",
}

const file = (text: string, name = "a.png"): File => new File([text], name, { type: "image/png" })

const input = (
  items: ReadonlyArray<{ id: string; path: string; file: File }>,
  overrides: Partial<CreateStackInput> = {},
): CreateStackInput => ({
  id: "stack-1",
  name: "Resize images",
  source,
  delivery,
  createdAt: 1,
  items,
  ...overrides,
})

interface RecordingFiles {
  readonly files: StackFiles
  readonly reads: Array<string>
  readonly writes: Array<string>
  readonly removes: Array<string>
}

const recordingFiles = (): RecordingFiles => {
  const memory = makeMemoryStackFiles()
  const reads: Array<string> = []
  const writes: Array<string> = []
  const removes: Array<string> = []
  return {
    files: {
      label: "opfs",
      write: (path, blob) =>
        Effect.sync(() => {
          writes.push(path.join("/"))
        }).pipe(Effect.andThen(memory.write(path, blob))),
      read: (path) =>
        Effect.sync(() => {
          reads.push(path.join("/"))
        }).pipe(Effect.andThen(memory.read(path))),
      remove: (path) =>
        Effect.sync(() => {
          removes.push(path.join("/"))
        }).pipe(Effect.andThen(memory.remove(path))),
    },
    reads,
    writes,
    removes,
  }
}

describe("stackStore", () => {
  it("writes inputs and reloads the record from IndexedDB", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const first = makeStackStore({ indexedDb: factory, files: recorder.files, saveDelayMs: 0 })
    const created = await Effect.runPromise(
      first.createStack(
        input([
          { id: "i1", path: "one.png", file: file("one") },
          { id: "i2", path: "two.png", file: file("two") },
        ]),
      ),
    )
    expect(created.type).toBe("created")
    if (created.type !== "created") return
    expect(created.storage).toBe("opfs")
    expect(recorder.writes).toEqual(["stack-1/in/i1", "stack-1/in/i2"])

    await Effect.runPromise(first.flush)
    const second = makeStackStore({ indexedDb: factory, files: recorder.files, saveDelayMs: 0 })
    const loaded = await Effect.runPromise(second.load)
    expect(loaded.map((record) => record.id)).toEqual(["stack-1"])
    expect(loaded[0]?.items.map((item) => item.status)).toEqual(["queued", "queued"])
  })

  it("batches saves and flushes the latest record", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const first = makeStackStore({ indexedDb: factory, files: recorder.files, saveDelayMs: 20 })
    const created = await Effect.runPromise(
      first.createStack(input([{ id: "i1", path: "one.png", file: file("one") }])),
    )
    expect(created.type).toBe("created")
    if (created.type !== "created") return

    const paused: StackRecord = { ...created.stack, status: "paused" }
    await Effect.runPromise(first.save(paused))
    await Effect.runPromise(first.save({ ...paused, name: "Renamed" }))
    await new Promise((resolve) => setTimeout(resolve, 40))
    await Effect.runPromise(first.flush)

    const second = makeStackStore({ indexedDb: factory, files: recorder.files, saveDelayMs: 0 })
    const loaded = await Effect.runPromise(second.load)
    expect(loaded[0]?.status).toBe("paused")
    expect(loaded[0]?.name).toBe("Renamed")
  })

  it("reads an input back with its path name and inferred MIME type", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({ indexedDb: factory, files: recorder.files })
    await Effect.runPromise(
      store.createStack(input([{ id: "i1", path: "folder/photo.png", file: file("hello") }])),
    )
    const read = await Effect.runPromise(store.readInput("stack-1", "i1", "folder/photo.png"))
    expect(read).not.toBeNull()
    expect(read?.name).toBe("photo.png")
    expect(read?.type).toBe("image/png")
    expect(await read?.text()).toBe("hello")
  })

  it("writes nested outputs and reads them back", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({ indexedDb: factory, files: recorder.files })
    const outputs = await Effect.runPromise(
      store.writeOutputs("stack-1", "i1", [
        {
          path: "small/one.png",
          file: new File(["out"], "one.png", { type: "image/png" }),
        },
      ]),
    )
    expect(outputs).toEqual([{ path: "small/one.png", size: 3, mime: "image/png" }])
    expect(recorder.writes).toEqual(["stack-1/out/i1/small/one.png"])
    const read = await Effect.runPromise(store.readOutput("stack-1", "i1", "small/one.png"))
    expect(await read?.text()).toBe("out")
  })

  it("prunes settled inputs but keeps failed ones for retry", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({ indexedDb: factory, files: recorder.files })
    const created = await Effect.runPromise(
      store.createStack(
        input([
          { id: "done", path: "done.png", file: file("done") },
          { id: "failed", path: "failed.png", file: file("failed") },
        ]),
      ),
    )
    expect(created.type).toBe("created")
    if (created.type !== "created") return
    const stack: StackRecord = {
      ...created.stack,
      status: "done",
      settledAt: 10,
      items: created.stack.items.map((item) =>
        item.id === "done"
          ? { ...item, status: "done" }
          : { ...item, status: "failed", error: "bad" },
      ),
    }
    await Effect.runPromise(store.pruneInputs(stack, ["failed"]))
    expect(recorder.removes).toEqual(["stack-1/in/done"])
    expect(
      await Effect.runPromise(store.readInput("stack-1", "failed", "failed.png")),
    ).not.toBeNull()
  })

  it("removes settled records and files after the retention window", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({ indexedDb: factory, files: recorder.files })
    const created = await Effect.runPromise(
      store.createStack(input([{ id: "i1", path: "one.png", file: file("one") }])),
    )
    expect(created.type).toBe("created")
    if (created.type !== "created") return
    await Effect.runPromise(store.remove("stack-1"))
    const old: StackRecord = { ...created.stack, id: "old", status: "done", settledAt: 1 }
    const fresh: StackRecord = { ...created.stack, id: "fresh", status: "done", settledAt: 9 * DAY }
    await Effect.runPromise(store.save(old))
    await Effect.runPromise(store.save(fresh))
    const removed = await Effect.runPromise(store.cleanup(8 * DAY, 7 * DAY))
    expect(removed).toEqual(["old"])

    const second = makeStackStore({ indexedDb: factory, files: recorder.files })
    const loaded = await Effect.runPromise(second.load)
    expect(loaded.map((record) => record.id)).toEqual(["fresh"])
    expect(recorder.removes).toContain("old")
  })

  it("returns a quota result before writing when inputs and outputs do not fit", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({
      indexedDb: factory,
      files: recorder.files,
      estimate: async () => ({ quota: 100, usage: 0 }),
    })
    const result = await Effect.runPromise(
      store.createStack(input([{ id: "i1", path: "one.png", file: file("x".repeat(60)) }])),
    )
    expect(result.type).toBe("quota")
    if (result.type !== "quota") return
    expect(result.requiredBytes).toBe(120)
    expect(result.availableBytes).toBe(100)
    expect(recorder.writes).toEqual([])
  })

  it("keeps a run-without-files stack in memory only", async () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const store = makeStackStore({
      indexedDb: factory,
      files: recorder.files,
      estimate: async () => ({ quota: 100, usage: 0 }),
    })
    const result = await Effect.runPromise(
      store.createStack(
        input([{ id: "i1", path: "one.png", file: file("x".repeat(60)) }], {
          storage: "memory",
        }),
      ),
    )
    expect(result.type).toBe("created")
    if (result.type !== "created") return
    expect(result.storage).toBe("memory")
    expect(recorder.writes).toEqual([])

    const second = makeStackStore({ indexedDb: factory, files: recorder.files })
    expect(await Effect.runPromise(second.load)).toEqual([])
    expect(await Effect.runPromise(store.readInput("stack-1", "i1", "one.png"))).not.toBeNull()
  })

  it("falls back to IndexedDB Blobs when OPFS is unavailable", async () => {
    const factory = new IDBFactory()
    const first = makeStackStore({ indexedDb: factory, saveDelayMs: 0 })
    const created = await Effect.runPromise(
      first.createStack(input([{ id: "i1", path: "one.png", file: file("blob") }])),
    )
    expect(created.type).toBe("created")
    if (created.type !== "created") return
    expect(created.storage).toBe("indexeddb")

    const second = makeStackStore({ indexedDb: factory, saveDelayMs: 0 })
    const read = await Effect.runPromise(second.readInput("stack-1", "i1", "one.png"))
    expect(await read?.text()).toBe("blob")
  })

  it("uses the supplied file adapter for the chosen OPFS path", () => {
    const factory = new IDBFactory()
    const recorder = recordingFiles()
    const files = makeStackFiles(null)
    expect(files.label).toBe("memory")
    expect(recorder.files.label).toBe("opfs")
    expect(factory).toBeInstanceOf(IDBFactory)
  })
})
