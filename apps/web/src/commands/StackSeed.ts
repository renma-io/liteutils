import { Command } from "effect/ui"
import { Effect, Schema } from "effect"
import { send } from "@xstate/effect"
import type { StackRecord } from "@liteutils/machines"
import { StackRuntime } from "../stacks/stackRuntime.ts"
import type { CreateStackInput } from "../stacks/stackStore.ts"

export const SeedResult = Schema.Struct({
  ok: Schema.Boolean,
  id: Schema.NullOr(Schema.String),
  message: Schema.String,
})
export type SeedResult = typeof SeedResult.Type

const withoutSettledAt = (record: StackRecord): StackRecord => {
  if (record.settledAt === undefined) return record
  // oxlint-disable-next-line no-unused-vars -- omit the optional field
  const { settledAt: _settledAt, ...rest } = record
  return rest
}

/**
 * Development and E2E seeding through the same public Create command and
 * store a future entry point uses. The production bundle has no route that
 * can issue it; `vite build --mode e2e` includes the page only for the suite.
 */
export class StackSeedCreate extends Command.Service<StackSeedCreate>()(
  "@liteutils/web/StackSeedCreate",
  {
    args: {
      input: Schema.Unknown,
      interrupt: Schema.optional(Schema.Boolean),
      paused: Schema.optional(Schema.Boolean),
    },
    success: SeedResult,
  },
) {
  static readonly layer = StackSeedCreate.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      return ({ input, interrupt, paused }) =>
        Effect.gen(function* () {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the dev page builds this shape
          const created = yield* runtime.store.createStack(input as CreateStackInput)
          if (created.type !== "created") {
            return {
              ok: false,
              id: null,
              message:
                created.type === "quota"
                  ? "There is not enough local storage for this seed stack."
                  : created.message,
            }
          }
          if (interrupt === true || paused === true) {
            const record = yield* runtime.store.get(created.stack.id)
            if (record === null) return { ok: false, id: null, message: "The seed record vanished." }
            const patched: StackRecord =
              interrupt === true
                ? {
                    ...withoutSettledAt(record),
                    status: "running",
                    items: record.items.map((item, index) =>
                      index === 0
                        ? { ...item, status: "running", pct: 31, step: 0, outputs: [] }
                        : { ...item, status: "queued", pct: 0, step: 0, outputs: [] },
                    ),
                  }
                : { ...withoutSettledAt(record), status: "paused" }
            yield* runtime.store.save(patched)
            yield* runtime.store.flush
            return {
              ok: true,
              id: created.stack.id,
              message:
                interrupt === true
                  ? "Created a stack with one item in flight. Reload the detail page to see it interrupted."
                  : "Created a paused stack with queued items.",
            }
          }
          yield* send(runtime.actor, { type: "CREATE", stack: created.stack })
          return {
            ok: true,
            id: created.stack.id,
            message: `Created ${created.stack.name} (${created.stack.items.length} files).`,
          }
        }).pipe(
          Effect.catchCause(() =>
            Effect.succeed<SeedResult>({
              ok: false,
              id: null,
              message: "The development stack could not be created.",
            }),
          ),
        )
    }),
  )
}
