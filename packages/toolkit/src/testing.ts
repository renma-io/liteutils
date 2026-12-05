import type { Block, Result } from "./blocks.ts"
import type { ComputeContext, ComputeDefinition } from "./define.ts"
import type { FieldSpec, Fields, ValuesOf } from "./fields.ts"
import { decodeValues } from "./fields.ts"

export interface TestOptions {
  readonly now?: Date
  /** Defaults to a constant so preset tests stay deterministic. */
  readonly random?: () => number
  readonly locale?: string
}

const constantRandom = (): number => 0.5

const pad = (value: number, length = 2): string => String(value).padStart(length, "0")

const localDate = (now: Date, withTime: boolean): string => {
  const date = `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return withTime ? `${date}T${pad(now.getHours())}:${pad(now.getMinutes())}` : date
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const resolveFieldDates = (field: FieldSpec, value: unknown, now: Date): unknown => {
  if (field.type === "date" && value === "today") return localDate(now, field.withTime === true)
  if (field.type === "list" && Array.isArray(value)) {
    return value.map((row) => (isRecord(row) ? resolveRecordDates(field.item, row, now) : row))
  }
  return value
}

const resolveRecordDates = <V extends object>(fields: Fields, values: V, now: Date): V => {
  const resolved: Record<string, unknown> = Object.fromEntries(Object.entries(values))
  for (const [key, field] of Object.entries(fields)) {
    resolved[key] = resolveFieldDates(field, resolved[key], now)
  }
  return resolved as V
}

const rawFrom = <F extends Fields>(
  fields: F,
  ...layers: ReadonlyArray<Partial<ValuesOf<F>> | undefined>
): Record<string, unknown> => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(fields)) {
    raw[key] = field.default
  }
  for (const layer of layers) {
    if (layer === undefined) continue
    for (const [key, value] of Object.entries(layer)) {
      if (value !== undefined) raw[key] = value
    }
  }
  return raw
}

const decodeOrThrow = <F extends Fields>(
  fields: F,
  raw: Readonly<Record<string, unknown>>,
  label: string,
): ValuesOf<F> => {
  const { values, issues } = decodeValues(fields, raw)
  if (issues.length > 0) {
    const detail = issues.map((issue) => `${issue.field}: ${issue.message}`).join("; ")
    throw new Error(`${label} has invalid values: ${detail}`)
  }
  return values
}

const contextFor = (
  presetSlug: string,
  options: TestOptions | undefined,
  now: Date,
): ComputeContext => ({
  now,
  random: options?.random ?? constantRandom,
  presetSlug,
  locale: options?.locale ?? "en-US",
})

const errorNoticeOf = (result: Result): Extract<Block, { kind: "notice" }> | undefined =>
  result.blocks.find(
    (block): block is Extract<Block, { kind: "notice" }> =>
      block.kind === "notice" && block.tone === "error",
  )

/**
 * Run every preset with its defaults and locked values. Throws when a preset's
 * defaults do not decode or when compute returns an error notice.
 */
export const runPresetDefaults = <F extends Fields>(
  definition: ComputeDefinition<F>,
  options?: TestOptions,
): ReadonlyArray<Result> => {
  const now = options?.now ?? new Date()
  return definition.meta.presets.map((preset) => {
    const raw = rawFrom(definition.meta.fields, preset.defaults, preset.locked)
    const values = decodeOrThrow(definition.meta.fields, raw, `Preset "${preset.slug}"`)
    const resolved = resolveRecordDates(definition.meta.fields, values, now)
    const result = definition.compute(resolved, contextFor(preset.slug, options, now))
    const error = errorNoticeOf(result)
    if (error !== undefined) {
      throw new Error(
        `Preset "${preset.slug}" returned an error notice: ${error.title}${error.body === undefined ? "" : ` — ${error.body}`}`,
      )
    }
    return result
  })
}

/** Compute one case from field defaults plus `values`. */
export const computeWith = <F extends Fields>(
  definition: ComputeDefinition<F>,
  values: Partial<ValuesOf<F>> = {},
  options?: TestOptions,
): Result => {
  const now = options?.now ?? new Date()
  const presetSlug = definition.meta.presets[0].slug
  const raw = rawFrom(definition.meta.fields, values)
  const decoded = decodeOrThrow(
    definition.meta.fields,
    raw,
    `Implementation "${definition.meta.id}"`,
  )
  const resolved = resolveRecordDates(definition.meta.fields, decoded, now)
  return definition.compute(resolved, contextFor(presetSlug, options, now))
}
