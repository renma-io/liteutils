// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"
import { TOOL_INDEX } from "@liteutils/tools-catalog"
import {
  FAVORITES_CHANGED_EVENT,
  FAVORITES_KEY,
  MAX_FAVORITES,
  clearFavorites,
  isFavorite,
  listFavorites,
  parseFavoritesValue,
  toggleFavorite,
} from "./favoritesStore.ts"

beforeEach(() => {
  localStorage.clear()
})

describe("favoritesStore", () => {
  it("tolerates missing, malformed and partial values", () => {
    expect(listFavorites()).toEqual([])
    localStorage.setItem(FAVORITES_KEY, "{not json")
    expect(listFavorites()).toEqual([])
    expect(parseFavoritesValue(JSON.stringify({ favorite: "json-formatter" }))).toEqual([])
    expect(parseFavoritesValue(JSON.stringify([null, 7, "", " ", "missing-tool"]))).toEqual([])
  })

  it("de-duplicates known tool slugs in their stored order", () => {
    expect(
      parseFavoritesValue(
        JSON.stringify(["pdf-merge", "json-formatter", "pdf-merge", "missing-tool", "word-count"]),
      ),
    ).toEqual(["pdf-merge", "json-formatter", "word-count"])
  })

  it("keeps the list bounded", () => {
    const slugs = TOOL_INDEX.slice(0, MAX_FAVORITES + 3).map((tool) => tool.slug)
    expect(parseFavoritesValue(JSON.stringify(slugs))).toHaveLength(MAX_FAVORITES)
  })

  it("adds the newest favorite first and removes it again", () => {
    expect(toggleFavorite("pdf-merge")).toBe(true)
    expect(toggleFavorite("json-formatter")).toBe(true)
    expect(listFavorites()).toEqual(["json-formatter", "pdf-merge"])
    expect(isFavorite("json-formatter")).toBe(true)
    expect(JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]")).toEqual([
      "json-formatter",
      "pdf-merge",
    ])

    expect(toggleFavorite("json-formatter")).toBe(false)
    expect(listFavorites()).toEqual(["pdf-merge"])
    expect(isFavorite("json-formatter")).toBe(false)
  })

  it("announces changes and clears the list", () => {
    const events: Array<Event> = []
    const listener = (event: Event) => events.push(event)
    document.addEventListener(FAVORITES_CHANGED_EVENT, listener)

    toggleFavorite("pdf-merge")
    clearFavorites()

    document.removeEventListener(FAVORITES_CHANGED_EVENT, listener)
    expect(events).toHaveLength(2)
    expect(listFavorites()).toEqual([])
    expect(localStorage.getItem(FAVORITES_KEY)).toBe("[]")
  })
})
