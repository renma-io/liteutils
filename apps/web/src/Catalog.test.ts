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
  ALL_RECIPE_SLUGS,
  CATALOG_INDEX,
  CATEGORIES,
  RECIPE_INDEX,
  TOOL_INDEX,
  TOOL_MANIFESTS,
  getRecipe,
  getTool,
  loadToolDefinition,
  searchTools,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import {
  LEGACY_CATALOG,
  LEGACY_MANIFEST_BY_SLUG,
  LEGACY_MANIFESTS,
  getLegacyManifest,
} from "@liteutils/tools-catalog/legacy"
import { getToolDetail } from "@liteutils/tools-catalog/details"
import { TOOL_LOADERS } from "@liteutils/tools-catalog/loaders"
import { TOOL_REGISTRY } from "@liteutils/tools-catalog/registry"
import { TOOL_SEARCH, searchIndexIssues } from "@liteutils/tools-catalog/search"

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null

const isDefinitionKind = (value: unknown): value is "compute" | "job" | "workspace" =>
  value === "compute" || value === "job" || value === "workspace"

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

      for (const drawer of LEGACY_CATALOG.categories) {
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
  it.effect("builds a generated index with unique slugs in known categories", () =>
    Effect.sync(() => {
      assert.isAtLeast(TOOL_INDEX.length, 1)

      const categoryIds = new Set(CATEGORIES.map((category) => category.id))
      const slugs = new Set<string>()
      for (const tool of TOOL_INDEX) {
        assert.isFalse(slugs.has(tool.slug), `duplicate slug: ${tool.slug}`)
        slugs.add(tool.slug)

        assert.isTrue(categoryIds.has(tool.category), `${tool.slug} has an unknown category`)
        assert.isFalse(
          tool.alsoIn.includes(tool.category),
          `${tool.slug} repeats its primary category in alsoIn`,
        )
        const alsoIn = new Set<string>()
        for (const category of tool.alsoIn) {
          assert.isFalse(alsoIn.has(category), `${tool.slug} repeats alsoIn ${category}`)
          alsoIn.add(category)
          assert.isTrue(categoryIds.has(category), `${tool.slug} alsoIn has an unknown category`)
        }

        assert.isTrue(
          tool.kind === "legacy" ||
            tool.kind === "compute" ||
            tool.kind === "job" ||
            tool.kind === "workspace",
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

  it.effect("keeps built-in recipes out of tool lookup while indexing their steps", () =>
    Effect.sync(() => {
      assert.isAtLeast(RECIPE_INDEX.length, 12)
      assert.deepEqual(
        RECIPE_INDEX.map((recipe) => recipe.slug),
        [...ALL_RECIPE_SLUGS],
      )
      assert.equal(CATALOG_INDEX.length, TOOL_INDEX.length + RECIPE_INDEX.length)
      assert.isTrue(TOOL_INDEX.every((entry) => entry.kind !== "recipe"))

      const toolSlugs = new Set(TOOL_INDEX.map((tool) => tool.slug))
      for (const recipe of RECIPE_INDEX) {
        assert.equal(recipe.kind, "recipe", `${recipe.slug} is not kind recipe`)
        assert.equal(recipe.impl, "", `${recipe.slug} recipe should have no implementation id`)
        assert.isDefined(recipe.io, `${recipe.slug} has no ports`)
        assert.isFalse(toolSlugs.has(recipe.slug), `${recipe.slug} is also a tool slug`)
        assert.isUndefined(getTool(recipe.slug), `${recipe.slug} leaked into tool lookup`)
        assert.equal(getRecipe(recipe.slug), recipe, `${recipe.slug} has no recipe lookup`)
        assert.isAtLeast(recipe.steps?.length ?? 0, 1, `${recipe.slug} has no recipe steps`)
        for (const step of recipe.steps ?? []) {
          assert.isDefined(getTool(step), `${recipe.slug} step "${step}" is not a tool`)
        }
      }
    }),
  )

  it.effect("keeps keywords in the lazy search index, not the eager rows", () =>
    Effect.sync(() => {
      assert.deepEqual(searchIndexIssues(), [])
      const searchBySlug = new Map(TOOL_SEARCH.map((entry) => [entry.slug, entry]))
      for (const entry of TOOL_INDEX) {
        const search = searchBySlug.get(entry.slug)
        assert.isDefined(search, `${entry.slug} has no search row`)
        if (search === undefined) continue
        assert.isTrue(search.keywords.length > 0, `${entry.slug} has no search keywords`)
        // The eager row keeps the positional keyword column empty.
        assert.deepEqual(entry.keywords, [], `${entry.slug} leaked keywords into the shell`)
        assert.equal(search.description, entry.description, `${entry.slug} copy diverged`)
        assert.equal(search.io, entry.io, `${entry.slug} ports diverged`)
      }
    }),
  )

  it.effect("points every implementation-backed entry at the registry", () =>
    Effect.sync(() => {
      const implementations = new Set<string>(Object.keys(TOOL_REGISTRY))
      const referenced = new Set<string>()

      for (const tool of TOOL_INDEX) {
        if (tool.kind === "legacy") continue
        assert.isTrue(
          implementations.has(tool.impl),
          `${tool.slug} points at unregistered implementation ${tool.impl}`,
        )
        referenced.add(tool.impl)
      }

      for (const implementation of implementations) {
        assert.isTrue(
          referenced.has(implementation),
          `registry entry ${implementation} has no page`,
        )
      }
    }),
  )

  it.effect("keeps the frozen manifest behind the ported entry", () =>
    Effect.sync(() => {
      const manifest = getLegacyManifest("pdf-redact")
      assert.isDefined(manifest)
      if (manifest === undefined) return
      assert.equal(manifest.primaryCategory, "paperwork")
      assert.isTrue(manifest.fields.length > 0)
      assert.equal(manifest.inputMode, "files")
      assert.equal(manifest.sample, "pdf")
      assert.equal(getTool("pdf-redact")?.kind, "workspace")
    }),
  )

  it.effect(
    "loads every registry entry with a default export of the declared kind",
    () =>
      Effect.gen(function* () {
        for (const [implementation, registration] of Object.entries(TOOL_REGISTRY)) {
          // The registry is a const object of differently shaped imports, so the
          // loop sees a union of promise types. The test only needs the value.
          const module: unknown = yield* Effect.promise(
            async (): Promise<unknown> => registration.load(),
          )
          assert.isTrue(isRecord(module), `${implementation} did not load a module`)
          if (!isRecord(module)) continue

          const definition = module.default
          assert.isTrue(isRecord(definition), `${implementation} has no default export`)
          if (!isRecord(definition)) continue

          const meta = definition.meta
          assert.isTrue(isRecord(meta), `${implementation} has no default-export meta`)
          if (!isRecord(meta)) continue

          assert.equal(meta.id, implementation, `${implementation} has a different meta id`)
          const kind = meta.kind
          if (!isDefinitionKind(kind)) {
            assert.fail(`${implementation} has an unknown kind`)
          }

          const declared = TOOL_INDEX.filter((entry) => entry.impl === implementation)
          assert.isAtLeast(declared.length, 1, `${implementation} has no catalog entry`)
          for (const entry of declared) {
            assert.isTrue(entry.kind === kind, `${entry.slug} kind differs from ${implementation}`)
          }

          switch (kind) {
            case "compute":
              assert.equal(
                typeof definition.compute,
                "function",
                `${implementation} has no compute`,
              )
              break
            case "job":
              assert.equal(typeof definition.run, "function", `${implementation} has no run`)
              break
            case "workspace":
              assert.equal(
                typeof definition.component,
                "function",
                `${implementation} has no component`,
              )
              break
          }
        }

        const definition = yield* Effect.promise(() => loadToolDefinition("pdf-redact"))
        assert.isTrue(isRecord(definition))
        if (isRecord(definition)) {
          const meta = definition["meta"]
          assert.isTrue(isRecord(meta))
          if (isRecord(meta)) {
            assert.equal(meta["id"], "pdf-redact")
            assert.equal(meta["kind"], "workspace")
          }
        }
      }),
    15_000,
  )

  it.effect("gives every page complete, non-stub metadata", () =>
    Effect.sync(() => {
      const searchBySlug = new Map(TOOL_SEARCH.map((entry) => [entry.slug, entry]))
      for (const summary of TOOL_MANIFESTS) {
        const tool = getToolDetail(summary.slug)
        const search = searchBySlug.get(summary.slug)
        assert.isDefined(tool, `${summary.slug} has no page-copy view`)
        assert.isDefined(search, `${summary.slug} has no search row`)
        if (tool === undefined || search === undefined) continue

        assert.isTrue(tool.description.trim().length > 0, `${tool.slug} has no description`)
        assert.isTrue(tool.faq.question.trim().length > 0, `${tool.slug} has no FAQ question`)
        assert.isTrue(tool.faq.answer.trim().length > 0, `${tool.slug} has no FAQ answer`)
        assert.isTrue(search.keywords.length > 0, `${tool.slug} has no keywords`)
        assert.include(tool.capabilities, "local-only", `${tool.slug} is not marked local-only`)

        // The full frozen manifest is still the source for the old copy.
        // The eager slice keeps its exact FAQ and related list; this test
        // checks both against the full file.
        const frozen = LEGACY_MANIFEST_BY_SLUG.get(tool.slug)
        if (frozen !== undefined) {
          assert.deepEqual(tool.faq, frozen.faq, `${tool.slug} changed its frozen FAQ`)
          for (const related of frozen.relatedSlugs) {
            assert.isDefined(
              getTool(related),
              `${tool.slug} frozen related slug ${related} no longer resolves`,
            )
          }
          assert.isTrue(frozen.example.trim().length > 0, `${tool.slug} has no example`)
          assert.isTrue(frozen.seoTitle.trim().length > 0, `${tool.slug} has no SEO title`)
          assert.isTrue(
            frozen.seoDescription.trim().length > 0,
            `${tool.slug} has no SEO description`,
          )
        } else {
          assert.isTrue(tool.example.trim().length > 0, `${tool.slug} has no example`)
          assert.isTrue(tool.seoTitle.trim().length > 0, `${tool.slug} has no SEO title`)
          assert.isTrue(
            tool.seoDescription.trim().length > 0,
            `${tool.slug} has no SEO description`,
          )
        }

        const fieldIds = new Set<string>()
        for (const field of tool.fields) {
          assert.isFalse(fieldIds.has(field.id), `${tool.slug} repeats field ${field.id}`)
          fieldIds.add(field.id)
          assert.isTrue(field.id.trim().length > 0, `${tool.slug} field ${field.id} has no id`)
        }

        const copy = `${tool.description} ${tool.example} ${tool.faq.answer}`.toLowerCase()
        assert.isFalse(
          /coming soon|not implemented|\btodo\b|\bstub\b/.test(copy),
          `${tool.slug} still has placeholder copy`,
        )
      }

      for (const manifest of LEGACY_MANIFESTS) {
        assert.isTrue(manifest.example.trim().length > 0, `${manifest.slug} has no example`)
        assert.isTrue(manifest.seoTitle.trim().length > 0, `${manifest.slug} has no SEO title`)
        assert.isTrue(
          manifest.seoDescription.trim().length > 0,
          `${manifest.slug} has no SEO description`,
        )
        for (const field of manifest.fields) {
          assert.isTrue(field.label.trim().length > 0, `${manifest.slug} has an unlabeled field`)
        }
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

  it.effect("serves every frozen page from a native implementation", () =>
    Effect.sync(() => {
      const legacy = TOOL_INDEX.filter((tool) => tool.kind === "legacy")
      assert.deepEqual(
        legacy.map((tool) => tool.slug),
        [],
        "every frozen workspace page now has a native implementation",
      )
      assert.isAbove(TOOL_INDEX.length, 0)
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

  it.effect("lists a page in every generated category it belongs to", () =>
    Effect.sync(() => {
      assert.isTrue(toolsByCategory("business").some((tool) => tool.slug === "compound-interest"))
      assert.isTrue(toolsByCategory("utilities").some((tool) => tool.slug === "compound-interest"))
      assert.isTrue(toolsByCategory("security").some((tool) => tool.slug === "password-generator"))
    }),
  )

  it.effect("keeps every legacy page in exactly one primary drawer", () =>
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
      const textTool = getTool("word-count")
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
