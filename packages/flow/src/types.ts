import type { AcceptToken, Io, Kind } from "@liteutils/toolkit"

/**
 * The part of a generated index entry the planner and normalizer read. It is
 * structurally the `IndexEntry` from `@liteutils/tools-catalog`; flow keeps a
 * local shape so it never imports the catalog package.
 */
export interface FlowEntry {
  readonly slug: string
  readonly name: string
  readonly impl: string
  readonly kind: Kind | "legacy" | "recipe"
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly acceptsMin?: number
  readonly featured: boolean
  readonly io: Io | null
}

/** Transitional implementation id for a v1 transform pseudo-step. */
export const LEGACY_TRANSFORM_IMPL = "legacy-transform"
/** Transitional tool id for a v1 transform pseudo-step. */
export const LEGACY_TRANSFORM_TOOL = "legacy-transform"
export const LEGACY_TRANSFORM_LABEL = "Text transform"
