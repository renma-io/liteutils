// oxlint-disable effecttsgo/strict-effect-provide -- test file is a declared entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import {
  CATEGORIES as TAXONOMY,
  CATEGORY_IDS,
  LEGACY_CATEGORY_MAP,
  LEGACY_DRAWER_IDS,
  inputModeUsesFiles,
  inputModeUsesText,
} from "@liteutils/domain"
import {
  CATALOG,
  CATEGORIES,
  TOOL_MANIFESTS,
  getLegacyManifest,
  getTool,
  loadToolDefinition,
  searchTools,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import { TOOL_LOADERS, loadToolModule } from "@liteutils/tools-catalog/loaders"

describe("category taxonomy", () => {
  it.effect("defines the fourteen ADR 0005 categories in order", () =>
    Effect.sync(() => {
      assert.deepEqual(
        TAXONOMY.map((category) => category.id),
        [...CATEGORY_IDS],
      )
      assert.deepEqual(
        TAXONOMY.map((category) => category.order),
        CATEGORY_IDS.map((_, index) => index + 1),
      )
      assert.equal(new Set(CATEGORY_IDS).size, CATEGORY_IDS.length)

      for (const category of TAXONOMY) {
        for (const value of [
          category.name,
          category.tagline,
          category.description,
          category.accent,
          category.icon,
        ]) {
          assert.isTrue(value.trim().length > 0, `${category.id} has an empty field`)
        }
      }
    }),
  )

  it.effect("maps every legacy drawer exactly once", () =>
    Effect.sync(() => {
      const owner = new Map<string, string>()
      for (const category of TAXONOMY) {
        for (const drawer of category.legacyIds) {
          assert.isFalse(
            owner.has(drawer),
            `${drawer} appears in more than one category's legacyIds`,
          )
          owner.set(drawer, category.id)
        }
      }

      assert.deepEqual([...owner.keys()].toSorted(), [...LEGACY_DRAWER_IDS].toSorted())
      assert.deepEqual(
        Object.keys(LEGACY_CATEGORY_MAP).toSorted(),
        [...LEGACY_DRAWER_IDS].toSorted(),
      )
      for (const drawer of LEGACY_DRAWER_IDS) {
        assert.equal(
          owner.get(drawer),
          LEGACY_CATEGORY_MAP[drawer],
          `${drawer} legacyIds and LEGACY_CATEGORY_MAP disagree`,
        )
      }

      for (const drawer of CATALOG.categories) {
        const category = TAXONOMY.find(
          (candidate) => candidate.id === LEGACY_CATEGORY_MAP[drawer.id],
        )
        assert.isDefined(category, `${drawer.id} has no replacement category`)
        if (category === undefined) continue
        assert.equal(category.accent, drawer.accent, `${drawer.id} changed accent`)
        assert.equal(category.tagline, drawer.tagline, `${drawer.id} changed tagline`)
      }
    }),
  )
})

describe("catalog integrity", () => {
  it.effect("builds the generated index across the ADR 0005 categories", () =>
    Effect.sync(() => {
      assert.equal(CATEGORIES.length, 14)
      assert.equal(TOOL_MANIFESTS.length, 144)

      const categoryIds = new Set(CATEGORIES.map((category) => category.id))
      for (const tool of TOOL_MANIFESTS) {
        assert.isTrue(categoryIds.has(tool.category), `${tool.slug} has an unknown category`)
        for (const alsoIn of tool.alsoIn) {
          assert.isTrue(categoryIds.has(alsoIn), `${tool.slug} alsoIn has an unknown category`)
        }
        assert.isTrue(
          tool.kind === "legacy" ||
            tool.kind === "compute" ||
            tool.kind === "job" ||
            tool.kind === "workspace" ||
            tool.kind === "recipe",
          `${tool.slug} has an unknown kind`,
        )
        assert.isTrue(tool.impl.length > 0, `${tool.slug} has no implementation id`)
      }

      const compound = getTool("compound-interest")
      assert.equal(compound?.kind, "compute")
      assert.equal(compound?.impl, "compound-interest")
      assert.equal(compound?.category, "business")
    }),
  )

  it.effect("keeps the full legacy manifest behind the generated entry", () =>
    Effect.sync(() => {
      const manifest = getLegacyManifest("pdf-merge")
      assert.isDefined(manifest)
      if (manifest === undefined) return
      assert.equal(manifest.primaryCategory, "paperwork")
      assert.isTrue(manifest.fields.length > 0)
      assert.equal(manifest.inputMode, "files")
      assert.equal(manifest.sample, "pdf")
      assert.equal(getTool("pdf-merge")?.kind, "legacy")
    }),
  )

  it.effect("loads a new entry through the generated registry", () =>
    Effect.gen(function* () {
      const definition = yield* Effect.promise(() => loadToolDefinition("compound-interest"))
      assert.isDefined(definition)
      assert.equal(typeof definition, "object")
      if (typeof definition !== "object" || definition === null) return
      assert.equal("compute" in definition, true)
      assert.equal("meta" in definition, true)
      assert.isUndefined(yield* Effect.promise(() => loadToolDefinition("pdf-merge")))
    }),
  )

  it.effect("gives every tool complete, non-stub metadata", () =>
    Effect.sync(() => {
      for (const tool of TOOL_MANIFESTS) {
        assert.isTrue(tool.description.trim().length > 0, `${tool.slug} has no description`)
        assert.isTrue(tool.example.trim().length > 0, `${tool.slug} has no example`)
        assert.isTrue(tool.faq.question.trim().length > 0, `${tool.slug} has no FAQ question`)
        assert.isTrue(tool.faq.answer.trim().length > 0, `${tool.slug} has no FAQ answer`)
        assert.isTrue(tool.seoTitle.trim().length > 0, `${tool.slug} has no SEO title`)
        assert.isTrue(tool.seoDescription.trim().length > 0, `${tool.slug} has no SEO description`)
        assert.isTrue(tool.keywords.length > 0, `${tool.slug} has no keywords`)
        assert.include(tool.capabilities, "local-only", `${tool.slug} is not marked local-only`)

        const fieldIds = new Set<string>()
        for (const field of tool.fields) {
          assert.isFalse(fieldIds.has(field.id), `${tool.slug} repeats field ${field.id}`)
          fieldIds.add(field.id)
          assert.isTrue(
            field.label.trim().length > 0,
            `${tool.slug} field ${field.id} has no label`,
          )
        }

        const copy = `${tool.description} ${tool.example} ${tool.faq.answer}`.toLowerCase()
        assert.isFalse(
          /coming soon|not implemented|\btodo\b|\bstub\b/.test(copy),
          `${tool.slug} still has placeholder copy`,
        )
      }
    }),
  )

  it.effect("resolves every related slug without self-references", () =>
    Effect.sync(() => {
      for (const tool of TOOL_MANIFESTS) {
        assert.isFalse(tool.relatedSlugs.includes(tool.slug), `${tool.slug} recommends itself`)
        for (const related of tool.relatedSlugs) {
          assert.isDefined(getTool(related), `${tool.slug} recommends unknown tool ${related}`)
        }
      }
    }),
  )

  it.effect("loads a runnable implementation for every tool", () =>
    Effect.gen(function* () {
      for (const tool of TOOL_MANIFESTS) {
        const module = yield* Effect.promise(() => loadToolModule(tool.slug))
        assert.isDefined(module, `${tool.slug} has no loadable implementation`)
        if (module === undefined) continue
        assert.equal(module.slug, tool.slug, `${tool.slug} loaded the wrong implementation`)
        assert.equal(typeof module.run, "function", `${tool.slug} has no run function`)
      }
    }),
  )

  it.effect("keeps primaryCategory inside categories and every slug unique", () =>
    Effect.sync(() => {
      const drawerIds = new Set(LEGACY_DRAWER_IDS)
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
          drawerIds.has(tool.primaryCategory),
          `${tool.slug} references an unknown legacy drawer`,
        )
        for (const category of tool.categories) {
          assert.isTrue(drawerIds.has(category), `${tool.slug} references ${category}`)
        }
        assert.isTrue(categoryIds.has(tool.category), `${tool.slug} has an unknown category`)

        assert.isTrue(tool.capabilities.length > 0, `${tool.slug} has no capability flags`)
        if (tool.kind === "legacy") {
          assert.isTrue(TOOL_LOADERS[tool.slug] !== undefined, `${tool.slug} has no lazy loader`)
        }
      }
    }),
  )

  it.effect("lists a tool in every generated category it belongs to", () =>
    Effect.sync(() => {
      assert.isTrue(toolsByCategory("business").some((tool) => tool.slug === "compound-interest"))
      assert.isTrue(toolsByCategory("utilities").some((tool) => tool.slug === "compound-interest"))
      assert.isTrue(toolsByCategory("security").some((tool) => tool.slug === "password-generator"))
    }),
  )

  it.effect("keeps every legacy tool in exactly one primary drawer", () =>
    Effect.sync(() => {
      for (const tool of TOOL_MANIFESTS) {
        if (tool.kind !== "legacy") continue
        assert.equal(tool.categories.length, 1, `${tool.slug} is cross-listed`)
        assert.equal(tool.categories[0], tool.primaryCategory)
      }
      assert.isTrue(toolsByCategory("security").some((tool) => tool.slug === "password-generator"))
      assert.isTrue(searchTools("password").some((tool) => tool.slug === "password-generator"))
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
