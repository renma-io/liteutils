import type { RecipeCatalog, RecipeMetaSource, RecipeStep } from "@liteutils/flow"
import { setPlannerEntries } from "@liteutils/flow"
import { TOOL_INDEX, getTool } from "@liteutils/tools-catalog"
import { TOOL_REGISTRY, type ImplementationId } from "@liteutils/tools-catalog/registry"

interface MetaModule {
  readonly meta?: RecipeMetaSource
}

const metaPromises = new Map<string, Promise<RecipeMetaSource | undefined>>()

/** Load a `meta.ts` through the generated registry, cached for this tab. */
export const loadRecipeMeta = (impl: string): Promise<RecipeMetaSource | undefined> => {
  const cached = metaPromises.get(impl)
  if (cached !== undefined) return cached
  const loader = TOOL_REGISTRY[impl as ImplementationId]
  if (loader === undefined) return Promise.resolve(undefined)
  const promise = loader
    .meta()
    .then((module) => (module as MetaModule).meta)
    .catch(() => undefined)
  metaPromises.set(impl, promise)
  return promise
}

let legacyTargets:
  | Promise<ReadonlyMap<string, { readonly slug: string; readonly impl: string }>>
  | undefined

const loadLegacyTargets = (): Promise<
  ReadonlyMap<string, { readonly slug: string; readonly impl: string }>
> => {
  if (legacyTargets !== undefined) return legacyTargets
  legacyTargets = (async () => {
    const targets = new Map<string, { readonly slug: string; readonly impl: string }>()
    await Promise.all(
      Object.entries(TOOL_REGISTRY).map(async ([impl, loader]) => {
        const module = (await loader.meta().catch(() => undefined)) as MetaModule | undefined
        for (const preset of module?.meta?.presets ?? []) {
          for (const legacySlug of preset.legacySlugs ?? []) {
            targets.set(legacySlug, { slug: preset.slug, impl })
          }
        }
      }),
    )
    return targets
  })()
  return legacyTargets
}

setPlannerEntries(TOOL_INDEX)

/**
 * The web catalog adapter for flow. The planner sees only the eager index; the
 * normalizer loads `meta.ts` through `generated/registry.ts`, never the tool
 * implementation or its worker chunk.
 */
export const recipeCatalog: RecipeCatalog = {
  entry: (slug) => getTool(slug),
  meta: loadRecipeMeta,
  legacyTarget: async (slug) => (await loadLegacyTargets()).get(slug),
}

/**
 * Text and list fields are left out of share links by default. Native steps
 * expose them in implementation meta; a legacy step still gets its field list
 * from the frozen manifest. Unknown tools leave every value out.
 */
const fieldsOf = async (
  step: RecipeStep,
): Promise<Readonly<Record<string, { readonly type?: string; readonly secret?: boolean }>>> => {
  const meta = await loadRecipeMeta(step.impl)
  return (
    (
      meta as
        | {
            readonly fields?: Readonly<
              Record<string, { readonly type?: string; readonly secret?: boolean }>
            >
          }
        | undefined
    )?.fields ?? {}
  )
}

export const privateFieldsFor = async (step: RecipeStep): Promise<ReadonlyArray<string>> => {
  const fields = await fieldsOf(step)
  if (Object.keys(fields).length > 0) {
    return Object.entries(fields)
      .filter(([, field]) => field.type === "text" || field.type === "list")
      .map(([key]) => key)
      .filter((key) => key in step.values)
  }
  const tool = getTool(step.tool)
  if (tool === undefined) return Object.keys(step.values)
  const legacyFields =
    tool.fields.length > 0
      ? tool.fields
      : ((await import("@liteutils/tools-catalog/legacy")).getLegacyManifest(tool.slug)?.fields ??
        [])
  return legacyFields
    .filter((field) => field.type === "text" || field.type === "textarea")
    .map((field) => field.id)
    .filter((key) => key in step.values)
}

/**
 * A secret field is omitted from a share link even when the visitor chose to
 * include text values. Recipe and stack persistence is handled by
 * `chain: false` on the implementation that owns the secret.
 */
export const secretFieldsFor = async (step: RecipeStep): Promise<ReadonlyArray<string>> => {
  const fields = await fieldsOf(step)
  return Object.entries(fields)
    .filter(([, field]) => field.secret === true)
    .map(([key]) => key)
    .filter((key) => key in step.values)
}
