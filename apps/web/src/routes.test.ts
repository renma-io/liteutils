import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { ALL_RECIPE_SLUGS } from "@liteutils/tools-catalog"
import { AppRoute, PRERENDER_PATHS } from "./routes.ts"

describe("the development galleries", () => {
  it("exist in the router but are never prerendered", () => {
    expect(AppRoute.print(AppRoute.Dev())).toBe("/dev/blocks")
    expect(PRERENDER_PATHS).not.toContain("/dev/blocks")
    expect(PRERENDER_PATHS).not.toContain("/dev/blocks/")
    expect(AppRoute.print(AppRoute.DevFields())).toBe("/dev/fields")
    expect(PRERENDER_PATHS).not.toContain("/dev/fields")
    expect(PRERENDER_PATHS).not.toContain("/dev/fields/")
  })
})

const tagOf = (path: string): string | undefined => {
  const parsed = AppRoute.parse(path)
  return Option.isSome(parsed) ? parsed.value._tag : undefined
}

describe("recipe routes", () => {
  it("keeps the editor aliases ahead of the built-in parameter", () => {
    expect(tagOf("/recipes/new")).toBe("RecipeNew")
    expect(tagOf("/recipes/edit/abc")).toBe("RecipeEdit")
    expect(tagOf("/recipes/mine/abc/edit")).toBe("RecipeMineEdit")
    expect(tagOf("/recipes/mine/abc")).toBe("RecipeMine")
    expect(tagOf("/recipes/web-ready-images")).toBe("RecipeBuiltin")
  })

  it("prints each recipe address and only prerenders the known shells", () => {
    expect(AppRoute.print(AppRoute.RecipeMine({ params: { id: "abc" } }))).toBe("/recipes/mine/abc")
    expect(AppRoute.print(AppRoute.RecipeBuiltin({ params: { slug: "web-ready-images" } }))).toBe(
      "/recipes/web-ready-images",
    )
    expect(PRERENDER_PATHS).toContain("/recipes")
    expect(PRERENDER_PATHS).toContain("/recipes/new")
    expect(PRERENDER_PATHS).toContain("/recipes/clean-dataset")
    for (const slug of ALL_RECIPE_SLUGS) {
      expect(PRERENDER_PATHS).toContain(`/recipes/${slug}`)
    }
  })
})
