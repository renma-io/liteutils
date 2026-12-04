/**
 * Pure TypeScript data transforms. No worker is required, so the pipeline's
 * guard skips straight from `idle` to `processing`.
 */
export const ENGINE_ID = "data" as const

export interface DataEngineAdapter {
  readonly id: typeof ENGINE_ID
  readonly supports: ReadonlyArray<string>
}

export const engine: DataEngineAdapter = {
  id: ENGINE_ID,
  supports: ["csv-to-json"],
}
