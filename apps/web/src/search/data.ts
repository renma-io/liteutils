import { TOOL_SEARCH } from "@liteutils/tools-catalog/search"
import { createToolSearch } from "./ranking.ts"

/**
 * The live tool ranker. `generated/search.json` carries the keyword half of
 * the index in its own lazy chunk; the palette and the recipe editor's step
 * picker are the only callers, so the entry shell never fetches it.
 */
export const rankTools = createToolSearch(TOOL_SEARCH)
