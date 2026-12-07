/**
 * The palette ships as a lazy chunk, but its open state and query live in the
 * App model. These small events keep the shell's Enter routing authoritative
 * without making the palette markup part of the entry chunk.
 */
export const PALETTE_QUERY_EVENT = "liteutils:palette-query"
export const PALETTE_CLOSE_EVENT = "liteutils:palette-close"
export const PALETTE_SUBMIT_EVENT = "liteutils:palette-submit"
