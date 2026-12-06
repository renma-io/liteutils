import { Effect, Layer, Stream } from "effect"
import {
  ToolExecutionError,
  ToolNotImplementedError,
  type ToolError,
  type ToolStreamEvent,
} from "@liteutils/domain"
import {
  BrowserLive,
  ToolExecutor,
  toolMatcherLayer,
  type JobWorkerEvent,
  type ToolExecutorApi,
} from "@liteutils/services"
import {
  fileItem,
  runFlow,
  StepRunner,
  type FlowEvent,
  type Plan,
  type PlannedStep,
} from "@liteutils/flow"
import { getTool, TOOL_MANIFESTS, type ToolModule } from "@liteutils/tools-catalog"
import { artifactOf } from "@liteutils/tools-catalog/core"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { toText, type Block, type Result } from "@liteutils/toolkit"
import { makeJobStepRunner } from "../flow/stepRunner.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { CopyText } from "../commands/CopyText.ts"
import { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { suggestToolsForMimes } from "../home/matching.ts"
import {
  DeskClear,
  DeskDelete,
  DeskDownload,
  DeskEvict,
  DeskList,
  DeskPin,
  DeskPreview,
  DeskPreviewClose,
  DeskRename,
  DeskSave,
  DeskSaveArtifacts,
  DeskStageFile,
} from "../commands/Desk.ts"
import {
  HistoryClear,
  HistoryList,
  HistoryRecordFile,
  HistoryRecordTool,
} from "../commands/History.ts"
import { PwaLifecycleLive } from "./PwaLifecycleActor.ts"
import { JobPool, jobPoolLayer, type JobPoolApi } from "../workers/JobPool.ts"
import { jobWorkerHostLayer } from "../workers/workerHost.ts"

const matcherLayer = toolMatcherLayer((mimes) =>
  Effect.sync(() => [...suggestToolsForMimes(TOOL_MANIFESTS, mimes)]),
)

/**
 * The frozen PDF merge is the Phase 5.1 long-task proof: the legacy page still
 * routes through the frozen workbench, but its bytes are processed in a pooled
 * worker. Phase 5.4 replaces this bridge with a ported job.
 */
const LEGACY_WORKER_SAFE: ReadonlySet<string> = new Set(["pdf-merge"])

let jobSequence = 0

const nextJobId = (): string => {
  jobSequence += 1
  return `job-${Date.now().toString(36)}-${jobSequence}`
}

const resultWithFiles = (files: ReadonlyArray<File>, text: string): Result => {
  const blocks: Array<Block> = files.map((file) => ({
    kind: "file",
    name: file.name,
    mime: file.type || "application/octet-stream",
    data: file,
  }))
  return {
    blocks,
    ...(text.length > 0 ? { primaryText: text } : {}),
  }
}

const isLegacyOutput = (
  value: unknown,
): value is { readonly files: ReadonlyArray<File>; readonly text: string } => {
  if (typeof value !== "object" || value === null) return false
  return (
    "files" in value &&
    Array.isArray(value.files) &&
    "text" in value &&
    typeof value.text === "string"
  )
}

const resultToToolEvent = (result: Result): ToolStreamEvent => {
  const files = result.blocks.flatMap((block) =>
    block.kind === "file" ? [new File([block.data], block.name, { type: block.mime })] : [],
  )
  return {
    type: "OUTPUTS",
    outputs: files.map((file) => artifactOf(file)),
    text: toText(result),
    result,
  }
}

const flowEventsToToolEvents = (
  events: Stream.Stream<FlowEvent>,
  toolSlug: string,
): Stream.Stream<ToolStreamEvent, ToolError> =>
  Stream.unwrap(
    Effect.sync(() => {
      let sawDone = false
      return events.pipe(
        Stream.flatMap((event): Stream.Stream<ToolStreamEvent, ToolError> => {
          switch (event.type) {
            case "StepStarted":
              return Stream.empty
            case "FlowDone":
              return sawDone
                ? Stream.empty
                : Stream.fail(
                    new ToolExecutionError({
                      toolSlug,
                      message: "The job did not report a result.",
                    }),
                  )
            case "StepProgress":
              return Stream.make({
                type: "PROGRESS",
                pct: event.pct,
                stage: event.stage,
              })
            case "StepDone":
              sawDone = true
              return Stream.make(resultToToolEvent(event.result))
            case "StepFailed":
              return Stream.fail(new ToolExecutionError({ toolSlug, message: event.message }))
            default: {
              const exhaustive: never = event
              return exhaustive
            }
          }
        }),
      )
    }),
  )

const legacyWorkerEventsToToolEvents = (
  events: Stream.Stream<JobWorkerEvent, ToolError>,
): Stream.Stream<ToolStreamEvent, ToolError> =>
  events.pipe(
    Stream.mapEffect((event): Effect.Effect<ToolStreamEvent, ToolError> => {
      if (event.type === "progress") {
        return Effect.succeed({
          type: "PROGRESS" as const,
          pct: event.pct,
          stage: event.stage,
        })
      }
      if (event.type === "failed") {
        return Effect.fail(new ToolExecutionError({ toolSlug: "legacy", message: event.message }))
      }
      if (!isLegacyOutput(event.result)) {
        return Effect.fail(
          new ToolExecutionError({
            toolSlug: "legacy",
            message: "The worker returned an invalid legacy result.",
          }),
        )
      }
      const result = resultWithFiles(event.result.files, event.result.text)
      const outputs = event.result.files.map((file) => artifactOf(file))
      return Effect.succeed({
        type: "OUTPUTS" as const,
        outputs,
        text: event.result.text,
        result,
      })
    }),
  )

const runLegacyMain = (
  input: Parameters<ToolExecutorApi["run"]>[0],
): Stream.Stream<ToolStreamEvent, ToolError> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const loaded: ToolModule | undefined = yield* Effect.promise(() =>
        loadToolModule(input.toolSlug),
      )
      if (loaded === undefined) {
        return Stream.fail(
          new ToolNotImplementedError({
            toolSlug: input.toolSlug,
            engineId: input.engineId,
          }),
        )
      }
      return loaded.run(input).pipe(
        Stream.map((event): ToolStreamEvent => {
          if (event.type !== "OUTPUTS") return event
          return {
            ...event,
            result: {
              blocks: [],
              ...(event.text.length > 0 ? { primaryText: event.text } : {}),
            },
          }
        }),
      )
    }),
  )

/**
 * A job page is a one-step flow. Keeping that step inside `runFlow` is what
 * makes the page share the recipe/stack routing, result-to-item conversion and
 * cancellation path instead of calling the pool directly.
 */
const runCatalogJob = (
  pool: JobPoolApi,
  toolSlug: string,
  implId: string,
  input: Parameters<ToolExecutorApi["run"]>[0],
): Stream.Stream<ToolStreamEvent, ToolError> =>
  Stream.unwrap(
    Effect.sync(() => {
      const tool = getTool(toolSlug)
      if (tool === undefined) {
        return Stream.fail(
          new ToolExecutionError({
            toolSlug,
            message: `Unknown tool “${toolSlug}”.`,
          }),
        )
      }
      const step: PlannedStep = {
        stepId: "job",
        tool: toolSlug,
        impl: implId,
        kind: "job",
        mode: "all",
        adapt: "none",
      }
      const plan: Plan = {
        steps: [step],
        issues: [],
        output: tool.io?.out ?? { type: "unknown" },
      }
      const items = input.files.map((file) => fileItem({ file, path: file.name }))
      const events = runFlow(plan, new Map([[step.stepId, { ...input.options }]]), items, {
        fanIn: "stop",
      }).pipe(Stream.provideService(StepRunner, makeJobStepRunner({ pool })))
      return flowEventsToToolEvents(events, toolSlug)
    }),
  )

const runLegacyInWorker = (
  pool: JobPoolApi,
  input: Parameters<ToolExecutorApi["run"]>[0],
): Stream.Stream<ToolStreamEvent, ToolError> =>
  legacyWorkerEventsToToolEvents(
    pool.run(
      {
        type: "legacy",
        jobId: nextJobId(),
        toolSlug: input.toolSlug,
        engineId: input.engineId,
        files: [...input.files],
        text: input.text,
        options: { ...input.options },
      },
      "foreground",
    ),
  )

const runToolInput = (
  pool: JobPoolApi,
  input: Parameters<ToolExecutorApi["run"]>[0],
): Stream.Stream<ToolStreamEvent, ToolError> => {
  const tool = getTool(input.toolSlug)
  if (tool?.kind === "job" && tool.impl !== "legacy") {
    return runCatalogJob(pool, tool.slug, tool.impl, input)
  }
  if (tool !== undefined && LEGACY_WORKER_SAFE.has(tool.slug)) {
    return runLegacyInWorker(pool, input)
  }
  return runLegacyMain(input)
}

const executorLayer: Layer.Layer<ToolExecutor, never, JobPool> = Layer.effect(
  ToolExecutor,
  Effect.gen(function* () {
    const pool = yield* JobPool
    return ToolExecutor.of({
      run: (input) => runToolInput(pool, input),
    })
  }),
)

/**
 * Shell commands need the browser capabilities; the stack and recipe
 * commands additionally need the tool executor. Building them in that order
 * keeps the layer graph explicit: capabilities → executor → commands.
 */
const ShellCommands = Layer.mergeAll(
  StageFiles.layer,
  StageSample.layer,
  CopyText.layer,
  DownloadSvgPng.layer,
  DeskList.layer,
  DeskSave.layer,
  DeskDelete.layer,
  DeskRename.layer,
  DeskPin.layer,
  DeskClear.layer,
  DeskDownload.layer,
  DeskStageFile.layer,
  DeskSaveArtifacts.layer,
  DeskEvict.layer,
  DeskPreview.layer,
  DeskPreviewClose.layer,
  HistoryList.layer,
  HistoryRecordFile.layer,
  HistoryRecordTool.layer,
  HistoryClear.layer,
  matcherLayer,
  PwaLifecycleLive,
)

const Jobs = jobPoolLayer().pipe(Layer.provideMerge(jobWorkerHostLayer))
const ToolServices = executorLayer.pipe(Layer.provideMerge(Jobs))

/**
 * Shell commands need the browser capabilities. Recipe and stack commands
 * live with the pages that use them, so the full catalog stays out of the
 * initial load on the home and tool pages.
 */
export const WebLive = Layer.mergeAll(ShellCommands, ToolServices).pipe(
  Layer.provideMerge(BrowserLive),
)

export type WebLiveServices = Layer.Success<typeof WebLive>

export { runToolInput }
