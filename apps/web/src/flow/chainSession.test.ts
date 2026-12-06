// @vitest-environment happy-dom
import { describe, expect, it, beforeEach } from "vitest"
import { getTool } from "@liteutils/tools-catalog"
import { STORAGE_KEY, readRecipesV2 } from "../recipeStore.ts"
import {
  chainHandoffFor,
  chainOutputFormat,
  chainPlan,
  chainStepInput,
  chainSuggestions,
  chooseChainTarget,
  saveChainAsRecipe,
} from "./chainSession.ts"
import {
  adoptChainValues,
  chainSeedFor,
  chainStepFor,
  chainSummary,
  clearChainSession,
  consumeChainStaged,
  readChainSession,
  truncateChainTo,
} from "./chainStorage.ts"

const json = '{"name":"Ada","age":36}'
const formatted = `{\n  "name": "Ada",\n  "age": 36\n}`

beforeEach(() => {
  clearChainSession()
  localStorage.clear()
  sessionStorage.clear()
})

const fromFormatter = () => {
  const formatter = getTool("json-formatter")
  if (formatter === undefined) throw new Error("JSON Formatter is missing from the index")
  return chainStepInput(formatter, { text: json, indent: "2", minify: false }, 1)
}

describe("chain session", () => {
  it("suggests fitting tools and puts JSON to CSV on the JSON result", () => {
    const formatter = getTool("json-formatter")
    if (formatter === undefined) throw new Error("JSON Formatter is missing")
    const suggestions = chainSuggestions(formatter.io?.out ?? null, formatter.slug, 10, "data")
    expect(suggestions.some((entry) => entry.slug === "json-to-csv")).toBe(true)
    expect(suggestions.some((entry) => entry.slug === "pdf-merge")).toBe(false)
  })

  it("stages text, survives a reload-like read, and remembers the breadcrumb", () => {
    const from = fromFormatter()
    const chosen = chooseChainTarget(from, "json-to-csv", {
      type: "text",
      text: formatted,
      format: "json",
    })
    expect(chosen.ok).toBe(true)

    const seed = chainSeedFor("json-to-csv")
    expect(seed?.staged).toEqual({ type: "text", text: formatted, format: "json" })
    expect(seed?.values).toEqual({})
    expect(chainSummary().map((crumb) => crumb.name)).toEqual(["JSON Formatter", "JSON to CSV"])

    adoptChainValues(
      "json-to-csv",
      { text: formatted, delimiter: "," },
      {
        impl: "json-to-csv",
        kind: "compute",
        v: 1,
      },
    )
    consumeChainStaged("json-to-csv")

    const reloaded = chainStepFor("json-to-csv")
    expect(reloaded?.values["text"]).toBe(formatted)
    expect(reloaded?.staged).toBeUndefined()
    expect(chainPlan().plan.issues).toEqual([])
  })

  it("truncates a breadcrumb back to an earlier step", () => {
    const from = fromFormatter()
    chooseChainTarget(from, "json-to-csv", {
      type: "text",
      text: formatted,
      format: "json",
    })
    const formatterStep = readChainSession()?.steps[0]
    expect(formatterStep).toBeDefined()
    truncateChainTo(formatterStep?.id ?? "")
    expect(chainSummary().map((crumb) => crumb.tool)).toEqual(["json-formatter"])
  })

  it("saves the typed steps as a uniquely named v2 recipe", () => {
    const from = fromFormatter()
    chooseChainTarget(from, "json-to-csv", {
      type: "text",
      text: formatted,
      format: "json",
    })
    adoptChainValues(
      "json-to-csv",
      { text: formatted, delimiter: "," },
      {
        impl: "json-to-csv",
        kind: "compute",
        v: 1,
      },
    )
    consumeChainStaged("json-to-csv")

    const saved = saveChainAsRecipe()
    expect(saved.ok).toBe(true)
    expect(saved.recipe?.schema).toBe(2)
    expect(saved.recipe?.id).toMatch(/[0-9a-f-]{20,}/)
    expect(saved.recipe?.name).toBe("JSON Formatter → JSON to CSV")
    expect(saved.recipe?.steps[0]?.values["text"]).toBe(json)
    expect(saved.recipe?.steps[1]?.values["text"]).toBe(formatted)

    const stored = readRecipesV2()
    expect(stored.some((recipe) => recipe.id === saved.recipe?.id)).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY)).toContain("JSON Formatter → JSON to CSV")

    // A second save of the same chain gets its own id and a distinct name.
    const again = saveChainAsRecipe()
    expect(again.recipe?.id).not.toBe(saved.recipe?.id)
    expect(again.recipe?.name).toBe("JSON Formatter → JSON to CSV 2")
  })

  it("turns a formatted result into the text a file step takes", () => {
    const handoff = chainHandoffFor("json-to-csv", { blocks: [], primaryText: formatted }, "json")
    expect(handoff.ok).toBe(true)
    if (handoff.ok && handoff.type === "text") {
      expect(handoff.staged).toEqual({ type: "text", text: formatted, format: "json" })
      expect(handoff.format).toBe("json")
    }
    expect(chainOutputFormat(getTool("json-to-csv"))).toBe("csv")
  })
})
