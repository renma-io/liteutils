import { Schema } from "effect"
import { gunzipSync, gzipSync } from "fflate"
import { RecipeOutput, type LegacyRecipe, type Recipe, type RecipeStep } from "./recipe.ts"

const ShareStep = Schema.Struct({
  id: Schema.optional(Schema.String),
  tool: Schema.String,
  impl: Schema.String,
  v: Schema.Finite,
  values: Schema.Record(Schema.String, Schema.Unknown),
  mode: Schema.optional(Schema.Literals(["each", "all"])),
  ask: Schema.optional(Schema.Array(Schema.String)),
  off: Schema.optional(Schema.Boolean),
})

const SharePayload = Schema.Struct({
  schema: Schema.Literal(2),
  name: Schema.String,
  description: Schema.optional(Schema.String),
  steps: Schema.Array(ShareStep),
  output: RecipeOutput,
})

const LegacyPayload = Schema.Struct({
  name: Schema.String,
  createdAt: Schema.optional(Schema.Finite),
  steps: Schema.Array(
    Schema.Struct({
      kind: Schema.optional(Schema.Literals(["tool", "transform", "output"])),
      toolSlug: Schema.String,
      options: Schema.Record(Schema.String, Schema.String),
    }),
  ),
})

export interface ShareOptions {
  /** Off by default: text and list values may be private. */
  readonly includeTextValues?: boolean
  /**
   * Field ids to omit when text values are off. The web layer supplies this
   * from implementation metas; without it the codec cannot know which values
   * are text or list fields and keeps them.
   */
  readonly privateFields?: (step: RecipeStep) => ReadonlyArray<string>
  /**
   * Secret fields to omit even when `includeTextValues` is on. A password field
   * must never reach a share link.
   */
  readonly secretFields?: (step: RecipeStep) => ReadonlyArray<string>
}

export interface DecodedShare {
  readonly format: "r2" | "v1-gz" | "v1-base64"
  readonly recipe: Recipe | LegacyRecipe
}

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")
}

const fromBase64Url = (value: string): Uint8Array => {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/")
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

const payloadFor = (recipe: Recipe, options: ShareOptions) => ({
  schema: 2 as const,
  name: recipe.name,
  ...(recipe.description === undefined ? {} : { description: recipe.description }),
  steps: recipe.steps.map((step) => {
    const privateFields = new Set(
      options.includeTextValues === true ? [] : (options.privateFields?.(step) ?? []),
    )
    for (const key of options.secretFields?.(step) ?? []) privateFields.add(key)
    const values = Object.fromEntries(
      Object.entries(step.values).filter(([key]) => !privateFields.has(key)),
    )
    return {
      id: step.id,
      tool: step.tool,
      impl: step.impl,
      v: step.v,
      values,
      ...(step.mode === undefined ? {} : { mode: step.mode }),
      ...(step.ask === undefined ? {} : { ask: [...step.ask] }),
      ...(step.off === undefined ? {} : { off: step.off }),
    }
  }),
  output: recipe.output,
})

/** `#recipe=r2.<base64url(gzip(JSON))>` (CONTRACTS §11.5). */
export const encodeShare = (recipe: Recipe, options: ShareOptions = {}): string => {
  const json = JSON.stringify(payloadFor(recipe, options))
  const compressed = gzipSync(new TextEncoder().encode(json), { level: 6 })
  return `r2.${toBase64Url(compressed)}`
}

const shareValue = (value: string): string => {
  const fromHash = /(?:[#&])recipe=([^&]+)/u.exec(value)?.[1]
  if (fromHash !== undefined) return decodeURIComponent(fromHash)
  return value.replace(/^#?recipe=/u, "")
}

const recipeFromShare = (value: unknown): Recipe => {
  const payload = Schema.decodeUnknownSync(SharePayload)(value)
  const now = Date.now()
  return {
    schema: 2,
    id: crypto.randomUUID(),
    name: payload.name,
    ...(payload.description === undefined ? {} : { description: payload.description }),
    steps: payload.steps.map((step, index) => ({
      id: step.id ?? `step-${index}`,
      tool: step.tool,
      impl: step.impl,
      v: step.v,
      values: { ...step.values },
      ...(step.mode === undefined ? {} : { mode: step.mode }),
      ...(step.ask === undefined ? {} : { ask: [...step.ask] }),
      ...(step.off === undefined ? {} : { off: step.off }),
    })),
    output: { ...payload.output },
    origin: "shared",
    createdAt: now,
    updatedAt: now,
  }
}

const legacyFromPayload = (value: unknown): LegacyRecipe => {
  const payload = Schema.decodeUnknownSync(LegacyPayload)(value)
  return {
    name: payload.name,
    ...(payload.createdAt === undefined ? {} : { createdAt: payload.createdAt }),
    steps: payload.steps.map((step, index) => ({
      id: `step-${index}-${step.kind ?? "tool"}`,
      ...(step.kind === undefined ? {} : { kind: step.kind }),
      toolSlug: step.toolSlug,
      options: { ...step.options },
    })),
  }
}

/**
 * Decode `r2.`, v1 `gz.` and v1 plain-base64 share values. New links use r2;
 * the two v1 forms keep decoding forever and go through normalization.
 */
export const decodeShare = (value: string): DecodedShare | null => {
  const payload = shareValue(value.trim())
  try {
    if (payload.startsWith("r2.")) {
      const bytes = gunzipSync(fromBase64Url(payload.slice(3)))
      return { format: "r2", recipe: recipeFromShare(JSON.parse(new TextDecoder().decode(bytes))) }
    }
    if (payload.startsWith("gz.")) {
      const bytes = gunzipSync(fromBase64Url(payload.slice(3)))
      return {
        format: "v1-gz",
        recipe: legacyFromPayload(JSON.parse(new TextDecoder().decode(bytes))),
      }
    }
    const bytes = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0))
    return {
      format: "v1-base64",
      recipe: legacyFromPayload(
        JSON.parse(decodeURIComponent(escape(new TextDecoder().decode(bytes)))),
      ),
    }
  } catch {
    return null
  }
}

/** Convenience for fixtures and the future share dialog. */
export const decodeShareRecipe = (value: string): Recipe | LegacyRecipe | null =>
  decodeShare(value)?.recipe ?? null
