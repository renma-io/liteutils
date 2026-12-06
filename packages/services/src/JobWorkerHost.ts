import { Context, Effect, Layer, Schema, Stream } from "effect"
import { CancelledError, EngineId, WorkerCrashedError } from "@liteutils/domain"

/**
 * The message a job page sends to a worker-backed job host. `values` are the
 * raw field values; the host decodes them against the implementation's fields
 * before calling `run`.
 */
export const JobWorkerRequest = Schema.Struct({
  type: Schema.Literal("job"),
  jobId: Schema.String,
  implId: Schema.String,
  files: Schema.Array(Schema.instanceOf(File)),
  values: Schema.Record(Schema.String, Schema.Unknown),
  presetSlug: Schema.String,
})
export type JobWorkerRequest = typeof JobWorkerRequest.Type

/**
 * A temporary bridge for the frozen legacy workbench: the Phase 5.1 long-task
 * proof runs the legacy PDF merge in the pool instead of on the main thread.
 * Phase 5.4 replaces it with a ported job implementation.
 */
export const LegacyWorkerRequest = Schema.Struct({
  type: Schema.Literal("legacy"),
  jobId: Schema.String,
  toolSlug: Schema.String,
  engineId: EngineId,
  files: Schema.Array(Schema.instanceOf(File)),
  text: Schema.String,
  options: Schema.Record(Schema.String, Schema.Unknown),
})
export type LegacyWorkerRequest = typeof LegacyWorkerRequest.Type

export const WorkerJobRequest = Schema.Union([JobWorkerRequest, LegacyWorkerRequest])
export type WorkerJobRequest = typeof WorkerJobRequest.Type

export type JobWorkerEvent =
  | { readonly type: "progress"; readonly pct: number; readonly stage: string }
  | { readonly type: "result"; readonly result: unknown }
  | { readonly type: "failed"; readonly message: string }

export interface JobWorkerChannel {
  /** Sends one run and streams its progress, then exactly one result or failure. */
  readonly run: (
    request: WorkerJobRequest,
  ) => Stream.Stream<JobWorkerEvent, WorkerCrashedError | CancelledError>
  /** Ask the worker to abort cooperatively. */
  readonly abort: Effect.Effect<void>
  /** Drop the worker; the next run starts a fresh one. */
  readonly terminate: Effect.Effect<void>
}

/**
 * One logical worker slot. The host owns the physical Worker for the slot and
 * creates it lazily on the first run. Slots are independent, so a crashed
 * worker only affects the slot that owns it.
 */
export interface JobWorkerHostApi {
  readonly open: (slotId: string) => JobWorkerChannel
}

export class JobWorkerHost extends Context.Service<JobWorkerHost, JobWorkerHostApi>()(
  "@liteutils/JobWorkerHost",
) {}

/**
 * Static prerendering never starts a Worker. A job that somehow reaches this
 * layer fails with the same typed error as a crashed slot.
 */
export const staticLayer: Layer.Layer<JobWorkerHost> = Layer.succeed(JobWorkerHost, {
  open: (slotId) => ({
    run: () =>
      Stream.fail(
        new WorkerCrashedError({
          engineId: `job-slot-${slotId}`,
          reason: "Workers are unavailable during static prerendering.",
        }),
      ),
    abort: Effect.void,
    terminate: Effect.void,
  }),
})
