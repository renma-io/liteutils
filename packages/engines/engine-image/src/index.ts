/**
 * OffscreenCanvas first, WASM codecs second. The worker adapter is registered
 * with the browser WorkerPool and the WASM loader once the codec chunk is
 * selected for the current tool.
 */
export const ENGINE_ID = "image" as const

export interface ImageEngineAdapter {
  readonly id: typeof ENGINE_ID
  readonly supports: ReadonlyArray<string>
  readonly requiresWorker: true
}

export const engine: ImageEngineAdapter = {
  id: ENGINE_ID,
  supports: ["image-resize", "image-convert"],
  requiresWorker: true,
}
