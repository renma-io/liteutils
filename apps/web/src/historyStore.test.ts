// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"
import {
  HISTORY_CHANGED_EVENT,
  HISTORY_KEY,
  MAX_HISTORY_FILES,
  MAX_HISTORY_TOOLS,
  clearHistory,
  listHistory,
  parseHistoryValue,
  recordFileTouch,
  recordToolVisit,
} from "./historyStore.ts"

beforeEach(() => {
  localStorage.clear()
})

describe("historyStore", () => {
  it("tolerates missing, malformed, and partial values", () => {
    expect(listHistory()).toEqual({ tools: [], files: [] })
    localStorage.setItem(HISTORY_KEY, "{not json")
    expect(listHistory()).toEqual({ tools: [], files: [] })
    expect(
      parseHistoryValue(
        JSON.stringify({
          tools: [{ slug: "json-format", name: "JSON Tidy", at: 2 }, { nope: true }],
          files: "wrong",
        }),
      ),
    ).toEqual({
      tools: [{ slug: "json-format", name: "JSON Tidy", at: 2 }],
      files: [],
    })
  })

  it("de-duplicates and keeps the newest tool visits first", () => {
    recordToolVisit({ slug: "json-format", name: "JSON Tidy" })
    recordToolVisit({ slug: "pdf-merge", name: "PDF Merge" })
    recordToolVisit({ slug: "json-format", name: "JSON Tidy" })
    const history = listHistory()
    expect(history.tools.map((tool) => tool.slug)).toEqual(["json-format", "pdf-merge"])
  })

  it("trims recent files and tools to their limits", () => {
    for (let index = 0; index < MAX_HISTORY_TOOLS + 3; index += 1) {
      recordToolVisit({ slug: `tool-${index}`, name: `Tool ${index}` })
    }
    for (let index = 0; index < MAX_HISTORY_FILES + 4; index += 1) {
      recordFileTouch({ id: `file-${index}`, name: `File ${index}` })
    }
    const history = listHistory()
    expect(history.tools).toHaveLength(MAX_HISTORY_TOOLS)
    expect(history.files).toHaveLength(MAX_HISTORY_FILES)
    expect(history.tools[0]?.slug).toBe(`tool-${MAX_HISTORY_TOOLS + 2}`)
    expect(history.files[0]?.id).toBe(`file-${MAX_HISTORY_FILES + 3}`)
  })

  it("clears one action without touching anything else", () => {
    recordToolVisit({ slug: "json-format", name: "JSON Tidy" })
    recordFileTouch({ id: "file-1", name: "notes.txt" })
    clearHistory()
    expect(listHistory()).toEqual({ tools: [], files: [] })
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull()
  })

  it("announces every write so the shell can refresh", () => {
    const events: Array<Event> = []
    const listener = (event: Event) => events.push(event)
    document.addEventListener(HISTORY_CHANGED_EVENT, listener)

    recordToolVisit({ slug: "json-format", name: "JSON Tidy" })
    recordFileTouch({ id: "file-1", name: "notes.txt" })
    clearHistory()

    document.removeEventListener(HISTORY_CHANGED_EVENT, listener)
    expect(events).toHaveLength(3)
  })
})
