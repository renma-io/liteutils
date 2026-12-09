import type { ToolManifest } from "@liteutils/domain"
import { TOOL_INDEX, getTool, type CatalogTool } from "./index.ts"
import rawDetails from "./generated/details.json"

interface ToolDetailRow {
  readonly faq: ToolManifest["faq"]
  readonly relatedSlugs: ReadonlyArray<string>
  readonly fields: ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>
}

/**
 * The FAQ and field-type slice generated from each preset's `copy` and its
 * implementation fields. This module is lazy: tool pages load it with their own
 * chunk, so the eager shell carries only the generated index.
 */
const TOOL_DETAILS = new Map<string, ToolDetailRow>()
for (const row of rawDetails as unknown as ReadonlyArray<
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
  TOOL_DETAILS.set(slug, {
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

const compatFor = (tool: CatalogTool): ToolDetailRow | undefined => {
  const direct = TOOL_DETAILS.get(tool.slug)
  if (direct !== undefined) return direct
  const renamed = (tool.legacySlugs ?? []).find(
    (legacySlug) => TOOL_DETAILS.get(legacySlug) !== undefined,
  )
  return renamed === undefined ? undefined : TOOL_DETAILS.get(renamed)
}

/**
 * The page-copy view of one tool: the eager index row plus the generated FAQ
 * and field types. Call it from a lazy page or host, never from the entry
 * shell.
 */
export const getToolDetail = (slug: string): CatalogTool | undefined => {
  const tool = getTool(slug)
  if (tool === undefined) return undefined
  const detail = compatFor(tool)
  if (detail === undefined) return tool
  const relatedSlugs = detail.relatedSlugs.map(
    (related) => LEGACY_SLUG_TARGETS.get(related) ?? related,
  )
  return {
    ...tool,
    faq: detail.faq,
    relatedSlugs,
    fields: detail.fields.map(([id, type]) => ({ id, type, label: id })),
  }
}

/** Every tool's page-copy view, for link groups and planner-free screens. */
export const TOOL_DETAILS_ALL: ReadonlyArray<CatalogTool> = TOOL_INDEX.flatMap((entry) => {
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
  return TOOL_DETAILS_ALL.filter(
    (candidate) =>
      candidate.slug !== slug &&
      (candidate.category === tool.category || candidate.alsoIn.includes(tool.category)),
  ).slice(0, 3)
}
