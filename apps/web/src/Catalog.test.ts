// oxlint-disable effecttsgo/strict-effect-provide -- test file is a declared entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { inputModeUsesFiles, inputModeUsesText } from "@liteutils/domain"
import {
  CATEGORIES,
  TOOL_MANIFESTS,
  getTool,
  searchTools,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import { TOOL_LOADERS } from "@liteutils/tools-catalog/loaders"

describe("catalog integrity", () => {
  it.effect("keeps primaryCategory inside categories and every slug unique", () =>
    Effect.sync(() => {
      const categoryIds = new Set(CATEGORIES.map((category) => category.id))
      const slugs = new Set<string>()

      for (const tool of TOOL_MANIFESTS) {
        assert.isFalse(slugs.has(tool.slug), `duplicate slug: ${tool.slug}`)
        slugs.add(tool.slug)

        assert.isTrue(tool.categories.length > 0, `${tool.slug} has no categories`)
        assert.isTrue(
          tool.categories.includes(tool.primaryCategory),
          `${tool.slug} primaryCategory is not in categories`,
        )
        assert.isTrue(
          categoryIds.has(tool.primaryCategory),
          `${tool.slug} references an unknown primary category`,
        )
        for (const category of tool.categories) {
          assert.isTrue(categoryIds.has(category), `${tool.slug} references ${category}`)
        }

        assert.isTrue(tool.capabilities.length > 0, `${tool.slug} has no capability flags`)
        assert.isTrue(TOOL_LOADERS[tool.slug] !== undefined, `${tool.slug} has no lazy loader`)
      }
    }),
  )

  it.effect("gives every category at least one tool", () =>
    Effect.sync(() => {
      for (const category of CATEGORIES) {
        assert.isTrue(
          toolsByCategory(category.id).length > 0,
          `${category.id} has no tools in the curated catalog`,
        )
      }
    }),
  )

  it.effect("keeps every tool in exactly one primary drawer at launch", () =>
    Effect.sync(() => {
      for (const tool of TOOL_MANIFESTS) {
        assert.equal(tool.categories.length, 1, `${tool.slug} is cross-listed`)
        assert.equal(tool.categories[0], tool.primaryCategory)
      }
      assert.isTrue(toolsByCategory("signal").some((tool) => tool.slug === "password-generator"))
      assert.isTrue(searchTools("signal").some((tool) => tool.slug === "password-generator"))
    }),
  )

  it.effect("derives the input surface from inputMode, not the archetype name", () =>
    Effect.sync(() => {
      const textTool = getTool("json-format")
      const fileTool = getTool("pdf-merge")
      assert.isDefined(textTool)
      assert.isDefined(fileTool)
      if (textTool === undefined || fileTool === undefined) return

      assert.isTrue(inputModeUsesText(textTool.inputMode))
      assert.isFalse(inputModeUsesFiles(textTool.inputMode))
      assert.isTrue(inputModeUsesFiles(fileTool.inputMode))
      assert.isFalse(inputModeUsesText(fileTool.inputMode))
    }),
  )
})
