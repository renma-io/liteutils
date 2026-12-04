/**
 * Text, Markdown and diff transforms. Everything here is synchronous and can
 * run on the main thread behind a `Command`; stream-shaped tools can still use
 * the same `ToolExecutor` contract.
 */
export const ENGINE_ID = "text" as const

export interface TextEngineAdapter {
  readonly id: typeof ENGINE_ID
  readonly supports: ReadonlyArray<string>
}

export const engine: TextEngineAdapter = {
  id: ENGINE_ID,
  supports: ["word-count", "markdown-preview", "flashcards"],
}
