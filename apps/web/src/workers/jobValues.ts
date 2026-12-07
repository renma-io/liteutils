import {
  decodeValues,
  type Fields,
  type JobDefinition,
  type Result,
  type ValuesOf,
  type WorkspaceDefinition,
} from "@liteutils/toolkit"

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isResult = (value: unknown): value is Result =>
  isRecord(value) && Array.isArray(value["blocks"])

/**
 * What a job definition and a workspace batch share. The worker and the flow
 * step runner only need the meta to decode values and the run to execute.
 */
export interface RunnableDefinition<F extends Fields> {
  readonly meta: JobDefinition<F>["meta"] | WorkspaceDefinition<F>["meta"]
  readonly runsIn: "worker" | "main"
  readonly run: JobDefinition<F>["run"]
}

const isWorkspaceWithBatch = (
  value: Readonly<Record<string, unknown>>,
): value is Readonly<Record<string, unknown>> & {
  readonly batch: Readonly<Record<string, unknown>>
} => isRecord(value["batch"])

/**
 * The generated registry and the worker message boundary are untyped, so the
 * runner narrows once here. A definition that is not a job or a workspace with
 * a batch is a build bug, not user input.
 */
export const asRunnableDefinition = (value: unknown): RunnableDefinition<Fields> => {
  if (!isRecord(value) || !isRecord(value["meta"])) {
    throw new Error("The registry entry is not a tool definition.")
  }
  const meta = value["meta"]
  if (meta["kind"] === "job") {
    if (typeof value["run"] !== "function") {
      throw new Error("The job definition has no run function.")
    }
    const runsIn = value["runsIn"]
    if (runsIn !== "worker" && runsIn !== "main") {
      throw new Error("The job definition has no valid runsIn.")
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
    return value as unknown as RunnableDefinition<Fields>
  }
  if (meta["kind"] === "workspace" && isWorkspaceWithBatch(value)) {
    const batch = value["batch"]
    if (typeof batch["run"] !== "function") {
      throw new Error("The workspace batch has no run function.")
    }
    const runsIn = batch["runsIn"]
    if (runsIn !== "worker" && runsIn !== "main") {
      throw new Error("The workspace batch has no valid runsIn.")
    }
    return {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
      meta: meta as unknown as RunnableDefinition<Fields>["meta"],
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked above
      run: batch["run"] as unknown as RunnableDefinition<Fields>["run"],
      runsIn,
    }
  }
  throw new Error("The registry entry is not a job or a workspace with a batch.")
}

/**
 * Narrow a registry entry to a job. Kept for callers that only run jobs; a
 * workspace batch uses `asRunnableDefinition`.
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

interface ValueDefinition<F extends Fields> {
  readonly meta: {
    readonly fields: F
    readonly presets: WorkspaceDefinition<F>["meta"]["presets"]
  }
}

/**
 * Merge the preset defaults and locked values, then decode the raw field
 * values. The worker and the main-thread route both use this, so a job (or a
 * workspace batch) sees the same values either way.
 */
export const decodeJobValues = <F extends Fields>(
  definition: ValueDefinition<F>,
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
