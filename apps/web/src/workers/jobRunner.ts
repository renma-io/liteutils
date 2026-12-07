import { Effect, Queue, Stream } from "effect"
import { ToolExecutionError } from "@liteutils/domain"
import type { JobWorkerEvent, JobWorkerRequest } from "@liteutils/services"
import type { Fields, JobDefinition, Result } from "@liteutils/toolkit"
import { loadRegistered } from "@liteutils/tools-catalog/registry"
import {
  asJobDefinition,
  asRunnableDefinition,
  decodeJobValues,
  isResult,
  messageOf,
  type RunnableDefinition,
} from "./jobValues.ts"

export { asJobDefinition, asRunnableDefinition }

export const loadJobDefinition = async (implId: string): Promise<JobDefinition<Fields>> => {
  const module = await loadRegistered(implId)
  return asJobDefinition(module.default)
}

/** Load a job, or a workspace's batch run, through the generated registry. */
export const loadRunnableDefinition = async (
  implId: string,
): Promise<RunnableDefinition<Fields>> => {
  const module = await loadRegistered(implId)
  return asRunnableDefinition(module.default)
}

const failure = (request: JobWorkerRequest, cause: unknown): ToolExecutionError =>
  new ToolExecutionError({
    toolSlug: request.jobId,
    message: messageOf(cause),
  })

/**
 * The `runsIn: "main"` route. It emits the same progress/result events as the
 * worker route, so the pipeline and the future JobHost do not branch on where
 * a job ran.
 */
export const runJobOnMain = <F extends Fields>(
  request: JobWorkerRequest,
  definition: RunnableDefinition<F>,
): Stream.Stream<JobWorkerEvent, ToolExecutionError> =>
  Stream.unwrap(
    Effect.gen(function* () {
      if (request.type !== "job") {
        return yield* new ToolExecutionError({
          toolSlug: request.jobId,
          message: "Only catalog jobs can run on the main thread.",
        })
      }
      const values = yield* Effect.try({
        try: () => decodeJobValues(definition, request.values, request.presetSlug),
        catch: (cause) => failure(request, cause),
      })

      return Stream.callback<JobWorkerEvent, ToolExecutionError>((queue) =>
        Effect.gen(function* () {
          const signal = yield* Effect.abortSignal
          const run: Effect.Effect<void, ToolExecutionError> = Effect.gen(function* () {
            const result = yield* Effect.tryPromise({
              try: () =>
                definition.run(
                  {
                    files: request.files,
                    values,
                    presetSlug: request.presetSlug,
                  },
                  {
                    signal,
                    progress: (pct, stage) => {
                      Queue.offerUnsafe(queue, {
                        type: "progress",
                        pct: Math.max(0, Math.min(100, pct)),
                        stage,
                      })
                    },
                  },
                ),
              catch: (cause) => failure(request, cause),
            })
            if (!isResult(result)) {
              return yield* new ToolExecutionError({
                toolSlug: request.jobId,
                message: "The job returned an invalid result.",
              })
            }
            yield* Queue.offer(queue, { type: "result", result: result satisfies Result })
            yield* Queue.end(queue)
          }).pipe(Effect.catch((cause) => Queue.fail(queue, cause)))
          yield* Effect.forkScoped(run)
        }),
      )
    }),
  )
