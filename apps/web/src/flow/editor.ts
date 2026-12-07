import {
  LEGACY_TRANSFORM_IMPL,
  plan,
  type FlowInput,
  type Recipe,
  type RecipeStep,
} from "@liteutils/flow"
import {
  decodeValues,
  F,
  TEXT_FORMATS,
  toText,
  type ComputeDefinition,
  type Fields,
  type FieldSpec,
  type Result,
  type TextFormat,
} from "@liteutils/toolkit"
import { getTool, loadToolDefinition, type CatalogTool } from "@liteutils/tools-catalog"
import { rawValue, rawValues } from "../fields/model.ts"
import { loadRecipeMeta } from "./catalog.ts"
import { applyFrozenTransform } from "./frozenTransforms.ts"

/** What the editor renders for one step, loaded through the generated registry. */
export interface EditorStepInfo {
  readonly fields: Fields
  readonly locked: ReadonlySet<string>
  readonly defaults: Readonly<Record<string, unknown>>
  readonly kind: "compute" | "job" | "workspace" | "legacy"
  readonly version: number
  readonly output?: TextFormat
  readonly nondeterministic: boolean
  readonly definition?: ComputeDefinition<Fields>
  readonly sampleKind?: string
}

interface EditorPreset extends Record<string, unknown> {
  readonly slug: string
  readonly defaults?: Readonly<Record<string, unknown>>
  readonly locked?: Readonly<Record<string, unknown>>
  readonly copy?: { readonly example?: string; readonly howTo?: ReadonlyArray<string> }
}

interface EditorMeta extends Record<string, unknown> {
  readonly version?: number
  readonly kind?: string
  readonly fields?: Fields
  readonly output?: string
  readonly nondeterministic?: boolean
  readonly sample?: string
  readonly presets: ReadonlyArray<EditorPreset>
}

const infoKey = (step: Pick<RecipeStep, "impl" | "tool">): string => `${step.impl}:${step.tool}`

const pending = new Map<string, Promise<EditorStepInfo | undefined>>()
const resolved = new Map<string, EditorStepInfo | undefined>()

const isComputeDefinition = (value: unknown): value is ComputeDefinition<Fields> =>
  typeof value === "object" &&
  value !== null &&
  "meta" in value &&
  "compute" in value &&
  typeof value.compute === "function"

const isTextFormat = (value: string): value is TextFormat =>
  TEXT_FORMATS.some((format) => format === value)

const legacyField = (field: CatalogTool["fields"][number]): FieldSpec | undefined => {
  const hint = field.hint === undefined ? {} : { hint: field.hint }
  const placeholder = field.placeholder === undefined ? {} : { placeholder: field.placeholder }
  switch (field.type) {
    case "textarea":
      return F.text(field.label, field.defaultValue ?? "", {
        ...hint,
        ...placeholder,
        multiline: true,
      })
    case "number":
    case "range":
      return F.number(field.label, Number(field.defaultValue ?? 0), {
        ...hint,
        ...(field.min === undefined ? {} : { min: field.min }),
        ...(field.max === undefined ? {} : { max: field.max }),
        ...(field.step === undefined ? {} : { step: field.step }),
        ...(field.unit === undefined ? {} : { unit: field.unit }),
        control: field.type === "range" ? "slider" : "input",
      })
    case "select": {
      const options = (field.options ?? []).map((option) => [option.value, option.label] as const)
      if (options.length === 0) return undefined
      return F.choice(field.label, field.defaultValue ?? options[0]?.[0] ?? "", options, hint)
    }
    case "checkbox":
      return F.toggle(field.label, field.defaultValue === "true", hint)
    case "color":
      return F.color(field.label, field.defaultValue ?? "#000000", hint)
    default:
      return F.text(field.label, field.defaultValue ?? "", { ...hint, ...placeholder })
  }
}

/** Legacy manifests still carry their own fields; convert them to FieldSpecs. */
const legacyFields = (tool: CatalogTool | undefined): Fields =>
  Object.fromEntries(
    (tool?.fields ?? []).flatMap((field) => {
      const spec = legacyField(field)
      return spec === undefined ? [] : [[field.id, spec] as const]
    }),
  )

const metaOf = (value: unknown): EditorMeta | undefined =>
  typeof value === "object" && value !== null && "presets" in value
    ? (value as unknown as EditorMeta)
    : undefined

const presetOf = (meta: EditorMeta, slug: string): EditorPreset | undefined =>
  meta.presets.find((preset) => preset.slug === slug)

const kindOf = (
  meta: EditorMeta | undefined,
  tool: CatalogTool | undefined,
): EditorStepInfo["kind"] => {
  if (meta?.kind === "job" || meta?.kind === "workspace" || meta?.kind === "compute") {
    return meta.kind
  }
  if (tool?.kind === "job" || tool?.kind === "workspace" || tool?.kind === "compute") {
    return tool.kind
  }
  return "legacy"
}

const loadInfo = async (step: RecipeStep): Promise<EditorStepInfo | undefined> => {
  const tool = getTool(step.tool)
  if (step.impl === LEGACY_TRANSFORM_IMPL) {
    return {
      fields: {},
      locked: new Set(),
      defaults: {},
      kind: "legacy",
      version: 1,
      nondeterministic: false,
    }
  }
  const isLegacy = step.impl === "legacy" || tool?.kind === "legacy"
  if (isLegacy) {
    const fields = legacyFields(tool)
    return {
      fields,
      locked: new Set(),
      defaults: rawValues(fields, {}),
      kind: "legacy",
      version: 1,
      nondeterministic: false,
      ...(tool?.sample === undefined ? {} : { sampleKind: tool.sample }),
    }
  }
  const meta = metaOf(await loadRecipeMeta(step.impl))
  const preset = meta === undefined ? undefined : presetOf(meta, step.tool)
  const definition = tool?.kind === "compute" ? await loadToolDefinition(step.tool) : undefined
  const compute = isComputeDefinition(definition) ? definition : undefined
  const fields = compute?.meta.fields ?? meta?.fields ?? {}
  const locked = new Set(Object.keys(preset?.locked ?? {}))
  const defaults = rawValues(fields, { ...preset?.defaults, ...preset?.locked })
  const rawOutput = compute?.meta.output ?? meta?.output
  const output = rawOutput !== undefined && isTextFormat(rawOutput) ? rawOutput : undefined
  return {
    fields,
    locked,
    defaults,
    kind: kindOf(meta, tool),
    version: compute?.meta.version ?? meta?.version ?? 1,
    nondeterministic: compute?.meta.nondeterministic === true,
    ...(output === undefined ? {} : { output }),
    ...(compute === undefined ? {} : { definition: compute }),
    ...(meta?.sample === undefined ? {} : { sampleKind: meta.sample }),
  }
}

/** Load every step's fields, preset defaults and compute function once. */
export const ensureEditorStep = async (step: RecipeStep): Promise<EditorStepInfo | undefined> => {
  const key = infoKey(step)
  if (resolved.has(key)) return resolved.get(key)
  const existing = pending.get(key)
  if (existing !== undefined) return existing
  const promise = loadInfo(step)
    .catch(() => undefined)
    .then((info) => {
      resolved.set(key, info)
      return info
    })
  pending.set(key, promise)
  return promise
}

export const ensureEditorRecipe = async (recipe: Recipe): Promise<void> => {
  const seen = new Set<string>()
  const loading: Array<Promise<EditorStepInfo | undefined>> = []
  for (const step of recipe.steps) {
    const key = infoKey(step)
    if (seen.has(key)) continue
    seen.add(key)
    loading.push(ensureEditorStep(step))
  }
  await Promise.all(loading)
}

/** The already-loaded info for a step; `undefined` while it is loading. */
export const editorStepInfo = (step: RecipeStep): EditorStepInfo | undefined =>
  resolved.get(infoKey(step))

/** Reset the cache between tests or when the language-specific fields change. */
export const clearEditorCache = (): void => {
  pending.clear()
  resolved.clear()
}

/** The raw values a control should show: saved values over preset defaults. */
export const stepValues = (
  step: RecipeStep,
  info: EditorStepInfo | undefined,
): Readonly<Record<string, unknown>> => {
  if (info === undefined) return { ...step.values }
  return Object.fromEntries(
    Object.entries(info.fields).map(([key, spec]) => [
      key,
      rawValue(spec, Object.hasOwn(step.values, key) ? step.values[key] : info.defaults[key]),
    ]),
  )
}

/** A fresh step for a tool, with every field at its preset default. */
export const createStep = async (slug: string): Promise<RecipeStep | undefined> => {
  const tool = getTool(slug)
  if (tool === undefined || tool.kind === "recipe" || tool.io === null) return undefined
  const step: RecipeStep = {
    id: crypto.randomUUID(),
    tool: tool.slug,
    impl: tool.impl,
    v: 1,
    values: {},
  }
  const info = await ensureEditorStep(step)
  if (info === undefined) return undefined
  return {
    ...step,
    v: info.version,
    values: { ...info.defaults },
  }
}

const primaryKey = (fields: Fields): string | undefined =>
  Object.entries(fields).find(([, field]) => field.type === "text" && field.primary === true)?.[0]

export const isFieldVisible = (
  field: FieldSpec,
  values: Readonly<Record<string, unknown>>,
): boolean => {
  if (field.visibleWhen === undefined) return true
  const actual = values[field.visibleWhen.field]
  return field.visibleWhen.is.some((expected) =>
    typeof expected === "boolean" ? actual === expected : String(actual) === expected,
  )
}

export interface StepPreview {
  readonly stepId: string
  readonly result: Result
  readonly text: string
}

export interface EditorPreview {
  readonly steps: ReadonlyArray<StepPreview>
  readonly output: string
}

const computeContext = (presetSlug: string) => ({
  now: new Date(),
  random: () => {
    const buffer = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buffer)
    return (buffer[0] ?? 0) / 0x1_0000_0000
  },
  presetSlug,
  locale: typeof navigator === "undefined" ? "en-US" : navigator.language,
})

/**
 * Re-run the leading compute steps synchronously for the preview cards. It
 * stops at the first job, legacy tool, planner issue or file handoff, because
 * those need a real run (the card's "Run to here").
 */
export const previewRecipe = (recipe: Recipe, text: string): EditorPreview => {
  const input: FlowInput = { type: "text" }
  const flowPlan = plan(recipe.steps, getTool, input)
  const planned = new Map(flowPlan.steps.map((step) => [step.stepId, step]))
  const blocked = new Set(flowPlan.issues.map((issue) => issue.stepId))
  const previews: Array<StepPreview> = []
  let current = text
  let first = true
  let stopped = false

  for (const step of recipe.steps) {
    if (step.off === true || stopped) continue
    if (step.impl === LEGACY_TRANSFORM_IMPL) {
      const output = applyFrozenTransform(step.values, current)
      previews.push({
        stepId: step.id,
        result: { blocks: [], primaryText: output },
        text: output,
      })
      current = output
      first = false
      continue
    }
    const plannedStep = planned.get(step.id)
    if (plannedStep === undefined || blocked.has(step.id) || plannedStep.kind !== "compute") {
      stopped = true
      continue
    }
    if (plannedStep.adapt !== "none") {
      stopped = true
      continue
    }
    const info = editorStepInfo(step)
    if (info === undefined || info.definition === undefined) {
      stopped = true
      continue
    }
    if (info.nondeterministic) {
      stopped = true
      continue
    }
    const raw = { ...info.defaults, ...step.values }
    const primary = primaryKey(info.fields)
    if (primary !== undefined) {
      const saved = raw[primary]
      raw[primary] =
        first && current.trim().length === 0 && typeof saved === "string" ? saved : current
    }
    const decoded = decodeValues(info.fields, raw)
    if (decoded.issues.length > 0) {
      stopped = true
      continue
    }
    let result: Result
    try {
      result = info.definition.compute(decoded.values, computeContext(step.tool))
    } catch {
      stopped = true
      continue
    }
    const output = result.primaryText ?? toText(result)
    previews.push({ stepId: step.id, result, text: output })
    current = output
    first = false
    if (output.trim().length === 0) stopped = true
  }

  return { steps: previews, output: previews.length === 0 ? "" : current }
}

/** The first block of a preview, for the collapsed card row. */
export const firstBlock = (result: Result): Result => ({
  ...result,
  blocks: result.blocks.slice(0, 1),
})
