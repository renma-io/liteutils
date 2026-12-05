import { Schema } from "effect"

/**
 * Small, clearable local history for the Desk. It only stores names and ids:
 * the files themselves stay in IndexedDB/OPFS, so clearing history never
 * touches the shelf. Every read is tolerant of old or hand-edited values and
 * every write is best-effort because localStorage can be unavailable (private
 * browsing, storage disabled, SSR).
 */
export const HistoryTool = Schema.Struct({
  slug: Schema.String,
  name: Schema.String,
  at: Schema.Finite,
})
export type HistoryTool = typeof HistoryTool.Type

export const HistoryFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  at: Schema.Finite,
})
export type HistoryFile = typeof HistoryFile.Type

export const HistoryState = Schema.Struct({
  tools: Schema.Array(HistoryTool),
  files: Schema.Array(HistoryFile),
})
export type HistoryState = typeof HistoryState.Type

export const HISTORY_KEY = "liteutils-history-v1"
/** Fired after any history write so the shell and `/recent` can refresh. */
export const HISTORY_CHANGED_EVENT = "liteutils:history-changed"
export const MAX_HISTORY_TOOLS = 8
export const MAX_HISTORY_FILES = 12

const emptyHistory = (): HistoryState => ({ tools: [], files: [] })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

const toolOf = (value: unknown): HistoryTool | null => {
  if (!isRecord(value)) return null
  const slug = value["slug"]
  const name = value["name"]
  const at = value["at"]
  return typeof slug === "string" &&
    slug.length > 0 &&
    typeof name === "string" &&
    name.length > 0 &&
    typeof at === "number" &&
    Number.isFinite(at)
    ? { slug, name, at }
    : null
}

const fileOf = (value: unknown): HistoryFile | null => {
  if (!isRecord(value)) return null
  const id = value["id"]
  const name = value["name"]
  const at = value["at"]
  return typeof id === "string" &&
    id.length > 0 &&
    typeof name === "string" &&
    name.length > 0 &&
    typeof at === "number" &&
    Number.isFinite(at)
    ? { id, name, at }
    : null
}

const normalize = <T extends { readonly at: number }>(
  values: ReadonlyArray<T>,
  key: (value: T) => string,
  limit: number,
): ReadonlyArray<T> => {
  const seen = new Set<string>()
  const unique: Array<T> = []
  for (const value of values) {
    const id = key(value)
    if (seen.has(id)) continue
    seen.add(id)
    unique.push(value)
  }
  return unique.toSorted((a, b) => b.at - a.at).slice(0, limit)
}

const parseHistory = (raw: string | null): HistoryState => {
  if (raw === null) return emptyHistory()
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return emptyHistory()
  }
  if (!isRecord(value)) return emptyHistory()
  const tools = Array.isArray(value["tools"])
    ? value["tools"].flatMap((item) => {
        const tool = toolOf(item)
        return tool === null ? [] : [tool]
      })
    : []
  const files = Array.isArray(value["files"])
    ? value["files"].flatMap((item) => {
        const file = fileOf(item)
        return file === null ? [] : [file]
      })
    : []
  return {
    tools: normalize(tools, (tool) => tool.slug, MAX_HISTORY_TOOLS),
    files: normalize(files, (file) => file.id, MAX_HISTORY_FILES),
  }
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

const readHistory = (): HistoryState => {
  const store = storage()
  if (store === null) return emptyHistory()
  try {
    return parseHistory(store.getItem(HISTORY_KEY))
  } catch {
    return emptyHistory()
  }
}

const notifyHistoryChanged = (): void => {
  try {
    if (typeof document === "undefined") return
    document.dispatchEvent(new Event(HISTORY_CHANGED_EVENT))
  } catch {
    // A closed document or a host without events is not a reason to fail.
  }
}

const writeHistory = (history: HistoryState): void => {
  const store = storage()
  if (store !== null) {
    try {
      store.setItem(HISTORY_KEY, JSON.stringify(history))
    } catch {
      // Quota or disabled storage: history is a convenience, never a blocker.
    }
  }
  notifyHistoryChanged()
}

export const listHistory = (): HistoryState => readHistory()

export const recordToolVisit = (input: {
  readonly slug: string
  readonly name: string
}): HistoryState => {
  const current = readHistory()
  const next: HistoryState = {
    tools: normalize(
      [{ slug: input.slug, name: input.name, at: Date.now() }, ...current.tools],
      (tool) => tool.slug,
      MAX_HISTORY_TOOLS,
    ),
    files: current.files,
  }
  writeHistory(next)
  return next
}

export const recordFileTouch = (input: {
  readonly id: string
  readonly name: string
}): HistoryState => {
  const current = readHistory()
  const next: HistoryState = {
    tools: current.tools,
    files: normalize(
      [{ id: input.id, name: input.name, at: Date.now() }, ...current.files],
      (file) => file.id,
      MAX_HISTORY_FILES,
    ),
  }
  writeHistory(next)
  return next
}

export const clearHistory = (): HistoryState => {
  const store = storage()
  if (store !== null) {
    try {
      store.removeItem(HISTORY_KEY)
    } catch {
      // Nothing to clear or storage is unavailable.
    }
  }
  notifyHistoryChanged()
  return emptyHistory()
}

/** Visible for unit tests; never reads storage. */
export const parseHistoryValue = (raw: string | null): HistoryState => parseHistory(raw)
