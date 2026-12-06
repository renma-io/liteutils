import type { WorkerJobRequest } from "@liteutils/services"

/** Messages from the page to the pooled job worker. */
export type JobHostRequest = WorkerJobRequest | { readonly type: "cancel"; readonly jobId: string }

/** Messages from the pooled job worker back to the page. */
export type JobHostResponse =
  | {
      readonly type: "progress"
      readonly jobId: string
      readonly pct: number
      readonly stage: string
    }
  | { readonly type: "result"; readonly jobId: string; readonly result: unknown }
  | { readonly type: "failed"; readonly jobId: string; readonly message: string }
  | { readonly type: "cancelled"; readonly jobId: string }
