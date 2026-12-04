import { Command } from "effect/ui"
import { Cause, Effect, Schema, Stream } from "effect"
import { getTool } from "@liteutils/tools-catalog"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { baseName } from "@liteutils/tools-catalog/core"
import {
  FileWorkspace,
  ToolExecutor,
  type FileWorkspaceApi,
  type ToolExecutorApi,
} from "@liteutils/services"

const StackItem = Schema.Struct({
  name: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
  outputNames: Schema.Array(Schema.String),
})
export type StackItem = typeof StackItem.Type

const StackResult = Schema.Struct({
  items: Schema.Array(StackItem),
  zipUrl: Schema.NullOr(Schema.String),
  zipName: Schema.NullOr(Schema.String),
})
export type StackResult = typeof StackResult.Type

interface StackArgs {
  readonly slug: string
  readonly ids: ReadonlyArray<string>
  readonly text: string
  readonly values: Readonly<Record<string, string>>
}

const failureResult = (message: string): StackResult => ({
  items: [{ name: "Stack", status: "failed", detail: message, outputNames: [] }],
  zipUrl: null,
  zipName: null,
})

const runStack = (args: StackArgs, workspace: FileWorkspaceApi, executor: ToolExecutorApi) =>
  Effect.gen(function* () {
    const tool = getTool(args.slug)
    if (tool === undefined) {
      return failureResult("Choose a file tool first.")
    }
    const zipEntries: Record<string, Uint8Array> = {}

    const runOne = (id: string, index: number) =>
      Effect.gen(function* () {
        const files = yield* workspace.resolveFiles([id])
        const file = files[0]
        const fileName = file?.name ?? `file-${index + 1}`
        const events = yield* executor
          .run({
            toolSlug: args.slug,
            engineId: tool.engineId,
            files,
            text: args.text,
            options: { text: args.text, ...args.values },
          })
          .pipe(Stream.runCollect)

        let resultText = ""
        let outputNames: Array<string> = []
        for (const event of events) {
          if (event.type !== "OUTPUTS") continue
          resultText = event.text
          outputNames = event.outputs.map((artifact) => artifact.name)
          for (const artifact of event.outputs) {
            const output =
              artifactFile(artifact.id) ??
              (artifact.objectUrl === undefined
                ? undefined
                : yield* Effect.promise(() =>
                    fetch(artifact.objectUrl ?? "")
                      .then((response) => response.blob())
                      .then(
                        (blob) => new File([blob], artifact.name, { type: artifact.mime }),
                        () => undefined,
                      ),
                  ))
            if (output === undefined) continue
            const path = `stack/${String(index + 1).padStart(2, "0")}-${baseName(fileName)}/${artifact.name}`
            zipEntries[path] = new Uint8Array(yield* Effect.promise(() => output.arrayBuffer()))
          }
        }
        if (resultText.length > 0 && outputNames.length === 0) {
          const path = `stack/${String(index + 1).padStart(2, "0")}-${baseName(fileName)}/result.txt`
          zipEntries[path] = new TextEncoder().encode(resultText)
          outputNames = ["result.txt"]
        }
        return {
          name: fileName,
          status: "done" as const,
          detail:
            outputNames.length > 0
              ? `${outputNames.length} output${outputNames.length === 1 ? "" : "s"}`
              : "Finished with no outputs",
          outputNames,
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.succeed({
            name: `file-${index + 1}`,
            status: "failed" as const,
            detail: Cause.pretty(cause).split("\n")[0] ?? "The tool failed on this file.",
            outputNames: [] as Array<string>,
          }),
        ),
      )

    const items = yield* Effect.forEach(args.ids, runOne, { concurrency: 1 })

    if (Object.keys(zipEntries).length === 0) {
      return { items, zipUrl: null, zipName: null }
    }

    const { zipSync } = yield* Effect.promise(() => import("fflate"))
    const zipped = zipSync(zipEntries, { level: 6 })
    const zipName = `${baseName(args.slug)}-stack.zip`
    const zipUrl = URL.createObjectURL(
      new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" }),
    )
    return { items, zipUrl, zipName }
  }).pipe(
    Effect.catchCause((cause) => Effect.succeed(failureResult(Cause.pretty(cause)))),
  )

export class StackRun extends Command.Service<StackRun>()("@liteutils/web/StackRun", {
  args: {
    slug: Schema.String,
    ids: Schema.Array(Schema.String),
    text: Schema.String,
    values: Schema.Record(Schema.String, Schema.String),
  },
  success: StackResult,
}) {
  static readonly layer = StackRun.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      const executor = yield* ToolExecutor
      return (args: StackArgs) => runStack(args, workspace, executor)
    }),
  )
}
