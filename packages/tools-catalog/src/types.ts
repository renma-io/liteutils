import type { CategoryId } from "@liteutils/domain"
import type { AcceptToken, IconName, Kind } from "@liteutils/toolkit"

/**
 * One row of the eager generated catalog (CONTRACTS §7). The search index
 * carries only what navigation, search and the future planner need; fields,
 * FAQ and example copy stay in the legacy manifest or the implementation.
 */
export type IndexKind = Kind | "legacy" | "recipe"

export interface IndexEntry {
  readonly slug: string
  readonly name: string
  readonly description: string
  readonly category: CategoryId
  readonly alsoIn: ReadonlyArray<CategoryId>
  readonly keywords: ReadonlyArray<string>
  readonly icon: IconName
  readonly kind: IndexKind
  readonly impl: string
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly featured: boolean
  readonly io: null
  readonly steps?: ReadonlyArray<string>
}
