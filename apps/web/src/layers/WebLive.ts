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
  type JobWorkerRequest,
  type ToolExecutorApi,
} from "@liteutils/services"
import { getTool, TOOL_MANIFESTS, type ToolModule } from "@liteutils/tools-catalog"
import { artifactOf } from "@liteutils/tools-catalog/core"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { toText, type Block, type Result } from "@liteutils/toolkit"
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
import { isResult } from "../workers/jobValues.ts"
import { loadJobDefinition, runJobOnMain } from "../workers/jobRunner.ts"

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

const asToolError = (cause: unknown): ToolExecutionError =>
  new ToolExecutionError({
    toolSlug: "job",
    message:
      cause instanceof Error && cause.message.trim().length > 0
        ? cause.message
        : "The job could not finish this input.",
  })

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

const jobEventsToToolEvents = (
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
        return Effect.fail(new ToolExecutionError({ toolSlug: "job", message: event.message }))
      }
      if (!isResult(event.result)) {
        return Effect.fail(
          new ToolExecutionError({
            toolSlug: "job",
            message: "The job returned an invalid result.",
          }),
        )
      }
      const result = event.result
      const files = result.blocks.flatMap((block) =>
        block.kind === "file" ? [new File([block.data], block.name, { type: block.mime })] : [],
      )
      const outputs = files.map((file) => artifactOf(file))
      return Effect.succeed({
        type: "OUTPUTS" as const,
        outputs,
        text: toText(result),
        result,
      })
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

const runCatalogJob = (
  pool: JobPoolApi,
  toolSlug: string,
  implId: string,
  input: Parameters<ToolExecutorApi["run"]>[0],
): Stream.Stream<ToolStreamEvent, ToolError> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const definition = yield* Effect.tryPromise({
        try: () => loadJobDefinition(implId),
        catch: asToolError,
      })
      const request: JobWorkerRequest = {
        type: "job",
        jobId: nextJobId(),
        implId,
        files: [...input.files],
        values: { ...input.options },
        presetSlug: toolSlug,
      }
      const events =
        definition.runsIn === "worker"
          ? pool.run(request, "foreground")
          : runJobOnMain(request, definition)
      return jobEventsToToolEvents(events)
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
