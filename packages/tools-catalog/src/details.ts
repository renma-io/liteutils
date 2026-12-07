import type { ToolManifest } from "@liteutils/domain"
import { TOOL_INDEX, getTool, type CatalogTool } from "./index.ts"
import rawLegacyCompat from "./generated/legacy-compat.json"

interface LegacyCompatTool {
  readonly faq: ToolManifest["faq"]
  readonly relatedSlugs: ReadonlyArray<string>
  readonly fields: ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>
}

/**
 * The frozen FAQ, related copy and field types from the pre-ADR-0005 catalog.
 * This module is lazy: tool pages load it with their own chunk, so the eager
 * shell carries only the generated index. The full manifests stay behind
 * `@liteutils/tools-catalog/legacy` until Phase 9.
 */
const LEGACY_COMPAT_TOOLS = new Map<string, LegacyCompatTool>()
for (const row of rawLegacyCompat as unknown as ReadonlyArray<
  readonly [string, string, string, string, string]
>) {
  const [slug, question, answer, related, fieldText] = row
  const fields =
    fieldText.length === 0
      ? []
      : fieldText.split("|").map((field) => {
          const colon = field.indexOf(":")
          return [field.slice(0, colon), field.slice(colon + 1)] as const
        })
  LEGACY_COMPAT_TOOLS.set(slug, {
    faq: { question, answer },
    relatedSlugs: related.length === 0 ? [] : related.split(","),
    fields: fields as ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>,
  })
}

/** Old slug -> current slug for every implementation that declares a rename. */
const LEGACY_SLUG_TARGETS: ReadonlyMap<string, string> = new Map(
  TOOL_INDEX.flatMap((entry) =>
    (entry.legacySlugs ?? []).map((legacySlug) => [legacySlug, entry.slug] as const),
  ),
)

const compatFor = (tool: CatalogTool): LegacyCompatTool | undefined => {
  const direct = LEGACY_COMPAT_TOOLS.get(tool.slug)
  if (direct !== undefined) return direct
  const renamed = (tool.legacySlugs ?? []).find(
    (legacySlug) => LEGACY_COMPAT_TOOLS.get(legacySlug) !== undefined,
  )
  return renamed === undefined ? undefined : LEGACY_COMPAT_TOOLS.get(renamed)
}

/**
 * The page-copy view of one tool: the eager index row plus the frozen FAQ,
 * related list and field types. Call it from a lazy page or host, never from
 * the entry shell.
 */
export const getToolDetail = (slug: string): CatalogTool | undefined => {
  const tool = getTool(slug)
  if (tool === undefined) return undefined
  const compat = compatFor(tool)
  if (compat === undefined) return tool
  const relatedSlugs = compat.relatedSlugs.map(
    (related) => LEGACY_SLUG_TARGETS.get(related) ?? related,
  )
  return {
    ...tool,
    faq: compat.faq,
    relatedSlugs,
    fields: compat.fields.map(([id, type]) => ({ id, type, label: id })),
  }
}

/** Every tool's page-copy view, for link groups and planner-free screens. */
export const TOOL_DETAILS: ReadonlyArray<CatalogTool> = TOOL_INDEX.flatMap((entry) => {
  const detail = getToolDetail(entry.slug)
  return detail === undefined ? [] : [detail]
})

export const relatedToolsDetailed = (slug: string): ReadonlyArray<CatalogTool> => {
  const tool = getToolDetail(slug)
  if (tool === undefined) return []
  if (tool.relatedSlugs.length > 0) {
    return tool.relatedSlugs.flatMap((related) => {
      const candidate = getToolDetail(related)
      return candidate === undefined ? [] : [candidate]
    })
  }
  return TOOL_DETAILS.filter(
    (candidate) =>
      candidate.slug !== slug &&
      (candidate.category === tool.category || candidate.alsoIn.includes(tool.category)),
  ).slice(0, 3)
}
