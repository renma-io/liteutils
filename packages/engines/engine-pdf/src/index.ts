/**
 * pdf-lib runs in a worker for large documents; pdf.js rendering can use its
 * own worker. Keep both behind this adapter so object URL lifetimes remain
 * owned by the workspace/actor Scope.
 */
export const ENGINE_ID = "pdf" as const

export interface PdfEngineAdapter {
  readonly id: typeof ENGINE_ID
  readonly supports: ReadonlyArray<string>
  readonly requiresWorker: true
}

export const engine: PdfEngineAdapter = {
  id: ENGINE_ID,
  supports: ["pdf-merge", "pdf-split", "invoice-generator"],
  requiresWorker: true,
}
