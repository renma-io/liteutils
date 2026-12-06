import type { CategoryId } from "@liteutils/domain"
import type { AcceptToken, IconName, Io, Kind } from "@liteutils/toolkit"

/**
 * One row of the eager generated catalog (CONTRACTS §7). The search index
 * carries only what navigation, search and the planner need; fields, FAQ and
 * example copy stay in the legacy manifest or the implementation.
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
  /** The job's primary verb, used by stack suggestions without loading meta. */
  readonly primaryAction?: string
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly acceptsMin?: number
  /** Old slugs that redirect to this entry. */
  readonly legacySlugs?: ReadonlyArray<string>
  readonly featured: boolean
  readonly io: Io | null
  readonly steps?: ReadonlyArray<string>
}
