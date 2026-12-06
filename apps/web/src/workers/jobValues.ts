import {
  decodeValues,
  type Fields,
  type JobDefinition,
  type Result,
  type ValuesOf,
} from "@liteutils/toolkit"

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isResult = (value: unknown): value is Result =>
  isRecord(value) && Array.isArray(value["blocks"])

/**
 * The generated registry and the worker message boundary are untyped, so the
 * job runner narrows once here. A definition that is not a job is a build bug,
 * not user input.
 */
export const asJobDefinition = (value: unknown): JobDefinition<Fields> => {
  if (!isRecord(value) || !isRecord(value["meta"]) || value["meta"]["kind"] !== "job") {
    throw new Error("The registry entry is not a job definition.")
  }
  if (typeof value["run"] !== "function") {
    throw new Error("The job definition has no run function.")
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
  return value as unknown as JobDefinition<Fields>
}

/**
 * Merge the preset defaults and locked values, then decode the raw field
 * values. The worker and the main-thread route both use this, so a job sees the
 * same values either way.
 */
export const decodeJobValues = <F extends Fields>(
  definition: JobDefinition<F>,
  raw: Readonly<Record<string, unknown>>,
  presetSlug: string,
): ValuesOf<F> => {
  const preset =
    definition.meta.presets.find((candidate) => candidate.slug === presetSlug) ??
    definition.meta.presets[0]
  const merged = {
    ...preset.defaults,
    ...raw,
    ...preset.locked,
  }
  const decoded = decodeValues(definition.meta.fields, merged)
  if (decoded.issues.length > 0) {
    throw new Error(decoded.issues.map((issue) => `${issue.field}: ${issue.message}`).join("; "))
  }
  return decoded.values
}

export const messageOf = (error: unknown): string => {
  if (error instanceof Error && error.message.trim().length > 0) return error.message
  if (typeof error === "string" && error.trim().length > 0) return error
  return "The job could not finish this input."
}
