import { Command } from "effect/ui"
import { Cause, Effect, Option, Result, Schema, Stream } from "effect"
import { FileArtifact, ToolError, ToolExecutionError, errorMessage } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { artifactOf, baseName } from "@liteutils/tools-catalog/core"
import {
  FileWorkspace,
  ToolExecutor,
  type FileWorkspaceApi,
  type ToolExecutorApi,
} from "@liteutils/services"
import { RecipeStep, outputFileFor } from "../recipeStore.ts"
import { applyTransform } from "../recipeTransforms.ts"

/**
 * One file in a stack run. `artifacts` keeps the serializable metadata for the
 * files this input produced; StackPage combines those artifacts into a ZIP
 * after every item has settled. The legacy per-run `zipUrl`/`zipName` stay on
 * the result for callers that used the old command shape, but the stack page
 * builds its own combined archive.
 */
export const StackItemSchema = Schema.Struct({
  fileId: Schema.String,
  name: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
  outputNames: Schema.Array(Schema.String),
  artifacts: Schema.Array(FileArtifact),
})
export type StackItem = typeof StackItemSchema.Type

const StackResult = Schema.Struct({
  items: Schema.Array(StackItemSchema),
  zipUrl: Schema.NullOr(Schema.String),
  zipName: Schema.NullOr(Schema.String),
})
export type StackResult = typeof StackResult.Type

export interface StackZipOutput {
  readonly name: string
  readonly artifacts: ReadonlyArray<FileArtifact>
}

const failureItem = (fileId: string, name: string, detail: string): StackItem => ({
  fileId,
  name,
  status: "failed",
  detail,
  outputNames: [],
  artifacts: [],
})

const failureResult = (message: string, fileId: string): StackResult => ({
  items: [failureItem(fileId, "Stack", message)],
  zipUrl: null,
  zipName: null,
})

const describeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (Schema.is(ToolError)(error)) return errorMessage(error)
    if (typeof error === "string" && error.trim().length > 0) return error
    if (error instanceof Error && error.message.trim().length > 0) return error.message
  }
  const defect = Cause.findDefect(cause)
  if (Result.isSuccess(defect)) {
    const value = defect.success
    if (value instanceof Error && value.message.trim().length > 0) return value.message
    if (typeof value === "string" && value.trim().length > 0) return value
  }
  return "The tool could not finish this file."
}

const pathPart = (value: string): string =>
  value.trim().length === 0 ? "file" : value.replaceAll("/", "-").replaceAll("\\", "-")

const isOutputStep = (step: RecipeStep): boolean => (step.kind ?? "tool") === "output"
const isTransformStep = (step: RecipeStep): boolean => (step.kind ?? "tool") === "transform"
const isToolStep = (step: RecipeStep): boolean => !isOutputStep(step) && !isTransformStep(step)

/**
 * Turn finished stack outputs into one downloadable ZIP. This only reads the
 * files tools already produced (through `artifactFile`), so clicking retry or
 * removing a receipt never runs a tool again.
 */
export const buildStackZip = async (
  slug: string,
  outputs: ReadonlyArray<StackZipOutput>,
): Promise<{ zipUrl: string; zipName: string } | null> => {
  const entries: Record<string, Uint8Array> = {}
  let sourceNumber = 0

  for (const output of outputs) {
    sourceNumber += 1
    const folder = `stack/${String(sourceNumber).padStart(2, "0")}-${pathPart(baseName(output.name))}`
    const usedNames = new Set<string>()
    for (const artifact of output.artifacts) {
      let bytes: ArrayBuffer | undefined
      try {
        const file = artifactFile(artifact.id)
        if (file !== undefined) {
          bytes = await file.arrayBuffer()
        } else if (artifact.objectUrl !== undefined) {
          bytes = await fetch(artifact.objectUrl)
            .then((response) => (response.ok ? response.arrayBuffer() : undefined))
            .catch(() => undefined)
        }
      } catch {
        bytes = undefined
      }
      if (bytes === undefined) continue

      let name = pathPart(artifact.name)
      if (usedNames.has(name)) {
        const dot = name.lastIndexOf(".")
        const stem = dot === -1 ? name : name.slice(0, dot)
        const extension = dot === -1 ? "" : name.slice(dot)
        let suffix = 2
        while (usedNames.has(`${stem}-${suffix}${extension}`)) suffix += 1
        name = `${stem}-${suffix}${extension}`
      }
      usedNames.add(name)
      entries[`${folder}/${name}`] = new Uint8Array(bytes)
    }
  }

  if (Object.keys(entries).length === 0) return null

  try {
    const { zipSync } = await import("fflate")
    const zipped = zipSync(entries, { level: 6 })
    return {
      zipUrl: URL.createObjectURL(
        new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" }),
      ),
      zipName: `${baseName(slug)}-stack.zip`,
    }
  } catch {
    return null
  }
}

interface StackArgs {
  readonly slug: string
  readonly ids: ReadonlyArray<string>
  readonly text: string
  readonly values: Readonly<Record<string, string>>
  readonly steps?: ReadonlyArray<RecipeStep> | undefined
}

interface StepOutcome {
  readonly text: string
  readonly artifacts: ReadonlyArray<FileArtifact>
  readonly outputNames: ReadonlyArray<string>
}

const runStack = (args: StackArgs, workspace: FileWorkspaceApi, executor: ToolExecutorApi) =>
  Effect.gen(function* () {
    const chain = args.steps !== undefined && args.steps.length > 0 ? args.steps : null
    if (chain === null && getTool(args.slug) === undefined) {
      return failureResult("Choose a file tool or a saved recipe first.", args.ids[0] ?? "")
    }
    if (chain !== null) {
      const missing = chain.find((step) => isToolStep(step) && getTool(step.toolSlug) === undefined)
      if (missing !== undefined) {
        return failureResult(
          `The recipe includes an unknown tool: ${missing.toolSlug}.`,
          args.ids[0] ?? "",
        )
      }
    }

    const runStep = (
      stepSlug: string,
      label: string,
      stepFiles: ReadonlyArray<File>,
      stepText: string,
      options: Readonly<Record<string, string>>,
    ) =>
      Effect.gen(function* () {
        const stepTool = getTool(stepSlug)
        if (stepTool === undefined) {
          return yield* new ToolExecutionError({
            toolSlug: stepSlug,
            message: `${label} uses an unknown tool: ${stepSlug}.`,
          })
        }
        const events = yield* executor
          .run({
            toolSlug: stepSlug,
            engineId: stepTool.engineId,
            files: stepFiles,
            text: stepText,
            options: { text: stepText, ...options },
          })
          .pipe(
            Stream.runCollect,
            Effect.catchCause((cause) =>
              Effect.fail(
                new ToolExecutionError({
                  toolSlug: stepSlug,
                  message: `${label} failed. ${describeCause(cause)}`,
                }),
              ),
            ),
          )

        let text = stepText
        let artifacts: ReadonlyArray<FileArtifact> = []
        for (const event of events) {
          if (event.type !== "OUTPUTS") continue
          text = event.text
          artifacts = event.outputs
        }
        return {
          text,
          artifacts,
          outputNames: artifacts.map((artifact) => artifact.name),
        } satisfies StepOutcome
      })

    const runOne = (id: string, index: number) =>
      Effect.gen(function* () {
        const files = yield* workspace.resolveFiles([id])
        const file = files[0]
        if (file === undefined) {
          return failureItem(
            id,
            `file-${index + 1}`,
            "That file is no longer in this tab. Add it to the stack again.",
          )
        }

        const fileName = file.name
        return yield* Effect.gen(function* () {
          let currentFiles: ReadonlyArray<File> = files
          let currentText = args.text
          let result: StepOutcome = { text: args.text, artifacts: [], outputNames: [] }

          if (chain === null) {
            result = yield* runStep(args.slug, "The tool", currentFiles, currentText, args.values)
          } else {
            for (const [stepIndex, step] of chain.entries()) {
              if (isTransformStep(step)) {
                result = {
                  text: applyTransform(step.options, currentText),
                  artifacts: [],
                  outputNames: [],
                }
              } else if (isOutputStep(step)) {
                const artifact = artifactOf(outputFileFor(step, currentText))
                result = {
                  text: currentText,
                  artifacts: [artifact],
                  outputNames: [artifact.name],
                }
              } else {
                const tool = getTool(step.toolSlug)
                const label = `Step ${stepIndex + 1}${tool === undefined ? "" : ` (${tool.name})`}`
                result = yield* runStep(
                  step.toolSlug,
                  label,
                  currentFiles,
                  currentText,
                  step.options,
                )
              }
              currentText = result.text
              currentFiles = result.artifacts.flatMap((artifact) => {
                const output = artifactFile(artifact.id)
                return output === undefined ? [] : [output]
              })
            }
          }

          let artifacts = result.artifacts
          let outputNames = [...result.outputNames]
          if (result.text.length > 0 && artifacts.length === 0) {
            const textArtifact = artifactOf(
              new File([result.text], "result.txt", { type: "text/plain" }),
            )
            artifacts = [textArtifact]
            outputNames = [textArtifact.name]
          }

          return {
            fileId: id,
            name: fileName,
            status: "done" as const,
            detail:
              outputNames.length > 0
                ? `${outputNames.length} output${outputNames.length === 1 ? "" : "s"}`
                : "Finished with no outputs",
            outputNames,
            artifacts,
          }
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.succeed(failureItem(id, fileName, describeCause(cause))),
          ),
        )
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.succeed(failureItem(id, `file-${index + 1}`, describeCause(cause))),
        ),
      )

    const items = yield* Effect.forEach(args.ids, runOne, { concurrency: 1 })
    return { items, zipUrl: null, zipName: null }
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.succeed(failureResult(describeCause(cause), args.ids[0] ?? "")),
    ),
  )

export class StackRun extends Command.Service<StackRun>()("@liteutils/web/StackRun", {
  args: {
    slug: Schema.String,
    ids: Schema.Array(Schema.String),
    text: Schema.String,
    values: Schema.Record(Schema.String, Schema.String),
    steps: Schema.optional(Schema.Array(RecipeStep)),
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
