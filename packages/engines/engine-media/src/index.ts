/**
 * ffmpeg.wasm adapter. Multi-threaded core requires crossOriginIsolated; the
 * capability check falls back to the single-threaded core instead of throwing.
 */
export const ENGINE_ID = "media" as const

export interface MediaEngineAdapter {
  readonly id: typeof ENGINE_ID
  readonly supports: ReadonlyArray<string>
  readonly requiresWorker: true
  readonly multiThreaded: boolean
}

export const engine: MediaEngineAdapter = {
  id: ENGINE_ID,
  supports: ["video-trim", "audio-convert"],
  requiresWorker: true,
  multiThreaded: typeof self !== "undefined" && self.crossOriginIsolated,
}
