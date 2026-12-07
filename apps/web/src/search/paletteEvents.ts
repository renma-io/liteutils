import { Schema } from "effect"
import { CATEGORY_IDS } from "@liteutils/domain"

/**
 * The palette ships as a lazy chunk, but its open state and query live in the
 * App model. These small events keep the shell's Enter routing authoritative
 * without making the palette markup part of the entry chunk.
 */
export const PALETTE_QUERY_EVENT = "liteutils:palette-query"
export const PALETTE_CLOSE_EVENT = "liteutils:palette-close"
export const PALETTE_SUBMIT_EVENT = "liteutils:palette-submit"

/**
 * The first ranked result the palette chose for Enter. The palette owns the
 * lazy keyword index, so it names the target and the App turns it into a route
 * without importing the ranker into the entry chunk.
 */
export const PaletteTarget = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("tool"), slug: Schema.String }),
  Schema.Struct({ kind: Schema.Literal("recipe"), id: Schema.String, builtin: Schema.Boolean }),
  Schema.Struct({ kind: Schema.Literal("category"), id: Schema.Literals(CATEGORY_IDS) }),
])
export type PaletteTarget = typeof PaletteTarget.Type
