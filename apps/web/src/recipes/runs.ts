/**
 * "Last run" is a small, device-only convenience for the library cards. It is
 * deliberately separate from the recipe store: a run is not part of the
 * recipe, and the value is tiny enough for localStorage.
 */
export const RECIPE_RUNS_KEY = "liteutils-recipe-runs-v1"

export const parseRecipeRuns = (raw: string | null): Readonly<Record<string, number>> => {
  if (raw === null) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" && Number.isFinite(entry[1]),
    ),
  )
}

const storage = (): Storage | null => {
  try {
    if (typeof window === "undefined") return null
    return window.localStorage ?? null
  } catch {
    return null
  }
}

export const readRecipeRuns = (): Readonly<Record<string, number>> => {
  const store = storage()
  if (store === null) return {}
  try {
    return parseRecipeRuns(store.getItem(RECIPE_RUNS_KEY))
  } catch {
    return {}
  }
}

export const lastRunOf = (id: string): number | undefined => readRecipeRuns()[id]

/** Record a successful or failed run; the card only needs the recency. */
export const recordRecipeRun = (id: string, at = Date.now()): void => {
  const store = storage()
  if (store === null) return
  try {
    const runs = readRecipeRuns()
    store.setItem(
      RECIPE_RUNS_KEY,
      JSON.stringify(
        Object.fromEntries(
          Object.entries({ ...runs, [id]: at })
            .toSorted((left, right) => right[1] - left[1])
            .slice(0, 200),
        ),
      ),
    )
  } catch {
    // A full or disabled storage only loses the convenience label.
  }
}
