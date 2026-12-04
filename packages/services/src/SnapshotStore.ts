import { Context, Effect, Layer, Ref } from "effect"
import { SnapshotDecodeError, StorageUnavailableError } from "@liteutils/domain"

export interface SnapshotStoreApi {
  readonly save: (key: string, json: string) => Effect.Effect<void, StorageUnavailableError>
  readonly load: (
    key: string,
  ) => Effect.Effect<string | undefined, StorageUnavailableError | SnapshotDecodeError>
  readonly clear: (key: string) => Effect.Effect<void>
  readonly clearAll: Effect.Effect<void>
}

export class SnapshotStore extends Context.Service<SnapshotStore, SnapshotStoreApi>()(
  "@liteutils/SnapshotStore",
) {}

/**
 * A deterministic in-memory implementation used by tests and prerendering.
 * The browser adapter can swap this for IndexedDB without changing callers:
 * only the two effects below are part of the contract.
 */
export const memoryLayer: Layer.Layer<SnapshotStore> = Layer.effect(
  SnapshotStore,
  Effect.gen(function* () {
    const entries = yield* Ref.make(new Map<string, string>())
    return SnapshotStore.of({
      save: (key, json) =>
        Ref.update(entries, (map) => new Map(map).set(key, json)).pipe(Effect.asVoid),
      load: (key) =>
        Ref.get(entries).pipe(
          Effect.flatMap((map) => {
            const value = map.get(key)
            return Effect.succeed(value)
          }),
        ),
      clear: (key) =>
        Ref.update(entries, (map) => {
          const next = new Map(map)
          next.delete(key)
          return next
        }),
      clearAll: Ref.set(entries, new Map()),
    })
  }),
)

export const staticLayer: Layer.Layer<SnapshotStore> = memoryLayer
