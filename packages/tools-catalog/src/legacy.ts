import { Schema } from "effect"
import type { Catalog, ToolManifest } from "@liteutils/domain"
import { Catalog as CatalogSchema } from "@liteutils/domain"
import rawCatalog from "./catalog.json"

/**
 * The frozen pre-ADR-0005 catalog. It is deliberately not imported by the
 * eager shell: `index.ts` reads the compact `generated/legacy-compat.json`
 * slice, and this module keeps the full manifests for legacy recipe steps,
 * migration tests and the pre-Phase-9 compatibility path. Importing it costs a
 * separate chunk, never the main catalog/search chunk.
 */
export const LEGACY_CATALOG: Catalog = Schema.decodeUnknownSync(CatalogSchema)(rawCatalog)

const validateCatalog = (catalog: Catalog): void => {
  const slugs = new Set<string>()
  for (const tool of catalog.tools) {
    if (slugs.has(tool.slug)) {
      throw new Error(`Duplicate tool slug in catalog: ${tool.slug}`)
    }
    slugs.add(tool.slug)
    if (!tool.categories.includes(tool.primaryCategory)) {
      throw new Error(
        `Tool ${tool.slug} has primaryCategory "${tool.primaryCategory}" outside its categories array.`,
      )
    }
  }
}

validateCatalog(LEGACY_CATALOG)

/** @deprecated Use `LEGACY_CATALOG`; the generated index is the catalog now. */
export const CATALOG = LEGACY_CATALOG

/** The legacy manifests in `catalog.json`, keyed by their stable slug. */
export const LEGACY_MANIFESTS: ReadonlyArray<ToolManifest> = LEGACY_CATALOG.tools
export const LEGACY_MANIFEST_BY_SLUG: ReadonlyMap<string, ToolManifest> = new Map(
  LEGACY_MANIFESTS.map((tool) => [tool.slug, tool]),
)

/** The frozen manifest behind one old slug, when there is one. */
export const getLegacyManifest = (slug: string): ToolManifest | undefined =>
  LEGACY_MANIFEST_BY_SLUG.get(slug)
