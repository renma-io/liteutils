import { Command } from "effect/ui"
import { Cause, Effect, Option, Schema } from "effect"
import { send } from "@xstate/effect"
import type { RecipeOutput, RecipeStep } from "@liteutils/flow"
import type { StackRecord } from "@liteutils/machines"
import { FileWorkspace } from "@liteutils/services"
import { StackRuntime } from "../stacks/stackRuntime.ts"
import {
  DEFAULT_STACK_DELIVERY,
  stackPathFor,
  STACK_FILE_LIMIT,
} from "../stacks/entry.ts"

/** One input a tool page, the Desk or the home drop can hand to the queue. */
export const CreateStackItem = Schema.Struct({
  /** A workspace id from StageFiles, resolved through FileWorkspace. */
  id: Schema.optional(Schema.String),
  /** An already-read File, used by direct pickers. */
  file: Schema.optional(Schema.instanceOf(File)),
  /** Overrides the path derived from webkitRelativePath or the file name. */
  path: Schema.optional(Schema.String),
})
export type CreateStackItem = typeof CreateStackItem.Type

export const CreateStackResult = Schema.Struct({
  ok: Schema.Boolean,
  id: Schema.NullOr(Schema.String),
  message: Schema.String,
  storage: Schema.NullOr(Schema.String),
})
export type CreateStackResult = typeof CreateStackResult.Type

const describeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (error instanceof Error && error.message.trim().length > 0) return error.message
  }
  return "The stack could not be created."
}

interface CreateStackArgs {
  readonly name: string
  readonly source: unknown
  readonly delivery?: unknown
  readonly fanIn?: "stop" | "skip-failed" | undefined
  readonly storage?: "files" | "memory" | undefined
  readonly items: ReadonlyArray<CreateStackItem>
}

const failure = (message: string): CreateStackResult => ({
  ok: false,
  id: null,
  message,
  storage: null,
})

/**
 * Every stack entry point uses this one command: it resolves the staged bytes
 * (or accepts files a picker just returned), snapshots the tool or recipe, and
 * hands the persisted record to the queue's public Create event. The queue is
 * already hosted by `entry-client.ts`, so the tray follows a stack as soon as
 * this resolves.
 */
export class CreateStack extends Command.Service<CreateStack>()("@liteutils/web/CreateStack", {
  args: {
    name: Schema.String,
    source: Schema.Unknown,
    delivery: Schema.optional(Schema.Unknown),
    fanIn: Schema.optional(Schema.Literals(["stop", "skip-failed"])),
    storage: Schema.optional(Schema.Literals(["files", "memory"])),
    items: Schema.Array(CreateStackItem),
  },
  success: CreateStackResult,
}) {
  static readonly layer = CreateStack.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      const workspace = yield* FileWorkspace

      return (args: CreateStackArgs) =>
        Effect.gen(function* () {
          if (args.items.length === 0) {
            return failure("Choose at least one file to start a stack.")
          }
          if (args.items.length > STACK_FILE_LIMIT) {
            return failure(`A stack takes at most ${STACK_FILE_LIMIT} files at once.`)
          }

          const resolved: Array<{
            readonly id: string
            readonly path: string
            readonly file: File
          }> = []
          for (const item of args.items) {
            let file = item.file
            if (file === undefined && item.id !== undefined) {
              const files = yield* workspace.resolveFiles([item.id]).pipe(
                Effect.catchCause(() => Effect.succeed([] as ReadonlyArray<File>)),
              )
              file = files[0]
            }
            if (file === undefined) {
              return failure("One of those files is no longer in this tab. Add it again.")
            }
            resolved.push({
              id: item.id ?? `stack-${crypto.randomUUID()}`,
              path: item.path ?? stackPathFor(file),
              file,
            })
          }

          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the queue validates the record's schemas
          const source = args.source as StackRecord["source"]
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the command schema stays serializable
          const delivery = (args.delivery ?? DEFAULT_STACK_DELIVERY) as RecipeOutput
          const created = yield* runtime.store.createStack({
            name: args.name,
            source,
            delivery,
            ...(args.fanIn === undefined ? {} : { fanIn: args.fanIn }),
            ...(args.storage === undefined ? {} : { storage: args.storage }),
            items: resolved,
          })
          if (created.type === "quota") {
            return failure(
              "There is not enough local storage for these files. Try a smaller batch.",
            )
          }
          if (created.type === "error") return failure(created.message)

          yield* send(runtime.actor, { type: "CREATE", stack: created.stack })
          return {
            ok: true,
            id: created.stack.id,
            message: `Created ${created.stack.name}.`,
            storage: created.storage,
          }
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.succeed(failure(describeCause(cause))),
          ),
        )
    }),
  )
}

/** Build the one-step source a tool page snapshots without importing the queue. */
export const toolStackSource = (step: RecipeStep): StackRecord["source"] => ({
  type: "tool",
  step,
})
