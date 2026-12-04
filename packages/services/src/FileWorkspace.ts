import { Context, Effect, Layer, Ref, Scope } from "effect"
import type { FileArtifact, WorkspaceFile } from "@liteutils/domain"
import {
  ArtifactNotFoundError,
  MemoryQuotaExceededError,
  WORKSPACE_QUOTA_BYTES,
} from "@liteutils/domain"

export interface FileWorkspaceApi {
  readonly addFiles: (files: ReadonlyArray<File>) => Effect.Effect<ReadonlyArray<WorkspaceFile>>
  readonly resolveFiles: (
    ids: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlyArray<File>, ArtifactNotFoundError>
  readonly registerOutputs: (
    files: ReadonlyArray<File>,
  ) => Effect.Effect<ReadonlyArray<FileArtifact>, MemoryQuotaExceededError, Scope.Scope>
  readonly evictOldest: (bytes: number) => Effect.Effect<number>
  readonly usageBytes: Effect.Effect<number>
  readonly clear: Effect.Effect<void>
}

export class FileWorkspace extends Context.Service<FileWorkspace, FileWorkspaceApi>()(
  "@liteutils/FileWorkspace",
) {}

export const staticLayer: Layer.Layer<FileWorkspace> = Layer.succeed(FileWorkspace, {
  addFiles: () => Effect.succeed([]),
  resolveFiles: (ids) =>
    Effect.fail(
      new ArtifactNotFoundError({
        artifactId: ids[0] ?? "unknown",
      }),
    ),
  registerOutputs: () => Effect.succeed([]),
  evictOldest: () => Effect.succeed(0),
  usageBytes: Effect.succeed(0),
  clear: Effect.void,
})

export const testLayer: Layer.Layer<FileWorkspace> = Layer.effect(
  FileWorkspace,
  Effect.gen(function* () {
    const entries = yield* Ref.make(new Map<string, File>())
    return FileWorkspace.of({
      addFiles: (files) =>
        Effect.gen(function* () {
          const current = yield* Ref.get(entries)
          const next = new Map(current)
          const metas: Array<WorkspaceFile> = []
          for (const file of files) {
            const id = `${file.name}:${file.size}:${file.lastModified}`
            next.set(id, file)
            metas.push(metadataOf(id, file))
          }
          yield* Ref.set(entries, next)
          return metas
        }),
      resolveFiles: (ids) =>
        Ref.get(entries).pipe(
          Effect.flatMap((current) => {
            const resolved: Array<File> = []
            for (const id of ids) {
              const file = current.get(id)
              if (file === undefined) {
                return Effect.fail(new ArtifactNotFoundError({ artifactId: id }))
              }
              resolved.push(file)
            }
            return Effect.succeed(resolved)
          }),
        ),
      registerOutputs: () => Effect.succeed([]),
      evictOldest: () => Effect.succeed(0),
      usageBytes: Effect.succeed(0),
      clear: Ref.set(entries, new Map()),
    })
  }),
)

const metadataOf = (id: string, file: File): WorkspaceFile => ({
  id,
  name: file.name,
  mime: file.type || "application/octet-stream",
  size: file.size,
  lastModified: file.lastModified,
})

/**
 * The browser implementation. Blob URLs are acquired in the caller's Scope,
 * so an actor can extend their lifetime with `withActorScope` and the finalizer
 * still runs deterministically when the tool or workspace is torn down.
 */
export const layer = (options?: { readonly quotaBytes?: number }): Layer.Layer<FileWorkspace> => {
  const quotaBytes = options?.quotaBytes ?? WORKSPACE_QUOTA_BYTES

  return Layer.effect(
    FileWorkspace,
    Effect.gen(function* () {
      const files = yield* Ref.make(new Map<string, File>())
      const metadata = yield* Ref.make(new Map<string, WorkspaceFile>())
      const retainedBytes = yield* Ref.make(0)
      const sequence = yield* Ref.make(0)

      const nextId = Ref.updateAndGet(sequence, (n) => n + 1).pipe(Effect.map((n) => `file-${n}`))

      const addFiles = (incoming: ReadonlyArray<File>) =>
        Effect.gen(function* () {
          const added: Array<WorkspaceFile> = []
          for (const file of incoming) {
            const id = yield* nextId
            const meta = metadataOf(id, file)
            yield* Ref.update(files, (map) => new Map(map).set(id, file))
            yield* Ref.update(metadata, (map) => new Map(map).set(id, meta))
            yield* Ref.update(retainedBytes, (n) => n + file.size)
            added.push(meta)
          }
          return added
        })

      const resolveFiles = (ids: ReadonlyArray<string>) =>
        Effect.gen(function* () {
          const current = yield* Ref.get(files)
          const resolved: Array<File> = []
          for (const id of ids) {
            const file = current.get(id)
            if (file === undefined) {
              return yield* new ArtifactNotFoundError({ artifactId: id })
            }
            resolved.push(file)
          }
          return resolved
        })

      const registerOutputs = (outputs: ReadonlyArray<File>) =>
        Effect.gen(function* () {
          const used = yield* Ref.get(retainedBytes)
          const requested = outputs.reduce((total, file) => total + file.size, 0)
          if (used + requested > quotaBytes) {
            return yield* new MemoryQuotaExceededError({
              requestedBytes: requested,
              retainedBytes: used,
              limitBytes: quotaBytes,
            })
          }

          const artifacts = yield* Effect.forEach(
            outputs,
            (file) =>
              Effect.gen(function* () {
                const id = yield* nextId
                const objectUrl = yield* Effect.acquireRelease(
                  Effect.sync(() => URL.createObjectURL(file)),
                  (url) => Effect.sync(() => URL.revokeObjectURL(url)),
                )
                return {
                  id,
                  name: file.name,
                  mime: file.type || "application/octet-stream",
                  size: file.size,
                  objectUrl,
                  createdAt: 0,
                } satisfies FileArtifact
              }),
            { concurrency: "unbounded" },
          )

          yield* Ref.update(retainedBytes, (n) => n + requested)
          return artifacts
        })

      const evictOldest = (bytes: number) =>
        Effect.gen(function* () {
          const current = yield* Ref.get(metadata)
          let freed = 0
          const removed = new Set<string>()
          for (const [id, meta] of current) {
            if (freed >= bytes) break
            removed.add(id)
            freed += meta.size
          }
          if (removed.size > 0) {
            yield* Ref.update(metadata, (map) => {
              const next = new Map(map)
              for (const id of removed) next.delete(id)
              return next
            })
            yield* Ref.update(files, (map) => {
              const next = new Map(map)
              for (const id of removed) next.delete(id)
              return next
            })
            yield* Ref.update(retainedBytes, (n) => Math.max(0, n - freed))
          }
          return freed
        })

      return FileWorkspace.of({
        addFiles,
        resolveFiles,
        registerOutputs,
        evictOldest,
        usageBytes: Ref.get(retainedBytes),
        clear: Effect.all(
          [Ref.set(files, new Map()), Ref.set(metadata, new Map()), Ref.set(retainedBytes, 0)],
          { concurrency: "unbounded" },
        ).pipe(Effect.asVoid),
      })
    }),
  )
}
