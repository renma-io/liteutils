import { getTool } from "@liteutils/tools-catalog"

/**
 * The starred tool pages. Favorites are a small ordered set of slugs kept in
 * localStorage; the catalog supplies the title, icon and link when they are
 * shown. Every read tolerates old, malformed or hand-edited values and every
 * write is best-effort because storage can be unavailable (private browsing,
 * embedded views, SSR).
 */
export const FAVORITES_KEY = "liteutils-favorites-v1"
export const FAVORITES_CHANGED_EVENT = "liteutils:favorites-changed"
export const MAX_FAVORITES = 50

/**
 * Keep only known tool pages, in newest-first order, without duplicates.
 * Dropping unknown slugs also cleans up favorites left behind by a catalog
 * change instead of rendering a dead link.
 */
const normalizeFavorites = (values: ReadonlyArray<unknown>): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const favorites: Array<string> = []
  for (const value of values) {
    if (typeof value !== "string") continue
    const slug = value.trim()
    if (slug.length === 0 || seen.has(slug) || getTool(slug) === undefined) continue
    seen.add(slug)
    favorites.push(slug)
    if (favorites.length === MAX_FAVORITES) break
  }
  return favorites
}

/** Visible for unit tests; never reads storage. */
export const parseFavoritesValue = (raw: string | null): ReadonlyArray<string> => {
  if (raw === null) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return []
  }
  return Array.isArray(value) ? normalizeFavorites(value) : []
}

const storage = (): Storage | null => {
  try {
    // `window` is absent during prerender; Node's experimental localStorage is
    // not the browser shelf, so never touch it on the server.
    if (typeof window === "undefined") return null
    return window.localStorage ?? null
  } catch {
    return null
  }
}

const readFavorites = (): ReadonlyArray<string> => {
  const store = storage()
  if (store === null) return []
  try {
    return parseFavoritesValue(store.getItem(FAVORITES_KEY))
  } catch {
    return []
  }
}

const notifyFavoritesChanged = (): void => {
  try {
    if (typeof document === "undefined") return
    document.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT))
  } catch {
    // A closed document or a host without events is not a reason to fail.
  }
}

const writeFavorites = (favorites: ReadonlyArray<string>): void => {
  const store = storage()
  if (store !== null) {
    try {
      store.setItem(FAVORITES_KEY, JSON.stringify(favorites))
    } catch {
      // Quota or disabled storage: favorites are a convenience, never a blocker.
    }
  }
  notifyFavoritesChanged()
}

export const listFavorites = (): ReadonlyArray<string> => readFavorites()

export const isFavorite = (slug: string): boolean => listFavorites().includes(slug)

/**
 * Add the slug to the front of the list, or remove it. Returns whether the
 * slug is a favorite after the toggle. The change event lets the shell and the
 * `/favorites` page refresh without a navigation.
 */
export const toggleFavorite = (slug: string): boolean => {
  const current = readFavorites()
  const favorite = current.includes(slug)
  const next = favorite ? current.filter((value) => value !== slug) : [slug, ...current]
  writeFavorites(normalizeFavorites(next))
  return !favorite
}

export const clearFavorites = (): void => {
  writeFavorites([])
}
