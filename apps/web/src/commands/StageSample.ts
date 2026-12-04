import { Command } from "effect/ui"
import { Effect, Schema } from "effect"
import { ToolSampleKind, WorkspaceFile } from "@liteutils/domain"
import { FileWorkspace } from "@liteutils/services"
import { createSampleFile } from "../samples.ts"

/**
 * Commands have a single success schema, so a sample build reports its own
 * failure instead of pushing an untagged error through the component runtime.
 */
export const SampleResult = Schema.Struct({
  file: Schema.optional(WorkspaceFile),
  error: Schema.optional(Schema.String),
})
export type SampleResult = typeof SampleResult.Type

export class StageSample extends Command.Service<StageSample>()("@liteutils/web/StageSample", {
  args: { kind: Schema.String },
  success: SampleResult,
}) {
  static readonly layer = StageSample.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      return ({ kind }) =>
        Effect.gen(function* () {
          const decoded = Schema.decodeUnknownOption(ToolSampleKind)(kind)
          if (decoded._tag === "None") {
            return { error: "That sample kind is not supported." }
          }
          const sample: { file?: File; error?: string } = yield* Effect.promise(() =>
            createSampleFile(decoded.value).then(
              (file) => ({ file }),
              (cause: unknown) => ({
                error: cause instanceof Error ? cause.message : "The sample could not be built.",
              }),
            ),
          )
          if (sample.file === undefined) {
            return { error: sample.error ?? "The sample could not be built." }
          }
          const [staged] = yield* workspace.addFiles([sample.file])
          return staged === undefined
            ? { error: "The sample could not be staged." }
            : { file: staged }
        })
    }),
  )
}
