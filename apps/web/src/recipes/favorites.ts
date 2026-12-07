/**
 * Recipe favorites are separate from tool favorites: the tool store only keeps
 * known catalog slugs. This list is local, ordered newest-first, and cleared
 * with the rest of the site's data.
 */
export const RECIPE_FAVORITES_KEY = "liteutils-recipe-favorites-v1"

const MAX_FAVORITES = 100

export const parseRecipeFavorites = (raw: string | null): ReadonlyArray<string> => {
  if (raw === null) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value.flatMap((entry) => {
    if (typeof entry !== "string") return []
    const id = entry.trim()
    if (id.length === 0 || seen.has(id) || seen.size >= MAX_FAVORITES) return []
    seen.add(id)
    return [id]
  })
}

const storage = (): Storage | null => {
  try {
    if (typeof window === "undefined") return null
    return window.localStorage ?? null
  } catch {
    return null
  }
}

export const readRecipeFavorites = (): ReadonlyArray<string> => {
  const store = storage()
  if (store === null) return []
  try {
    return parseRecipeFavorites(store.getItem(RECIPE_FAVORITES_KEY))
  } catch {
    return []
  }
}

export const isRecipeFavorite = (id: string): boolean => readRecipeFavorites().includes(id)

/** Toggle an id and return whether it is a favorite after the change. */
export const toggleRecipeFavorite = (id: string): boolean => {
  const current = readRecipeFavorites()
  const favorite = current.includes(id)
  const next = favorite ? current.filter((candidate) => candidate !== id) : [id, ...current]
  const store = storage()
  if (store !== null) {
    try {
      store.setItem(RECIPE_FAVORITES_KEY, JSON.stringify(next.slice(0, MAX_FAVORITES)))
    } catch {
      // Favorites are a convenience, never a blocker.
    }
  }
  return !favorite
}
