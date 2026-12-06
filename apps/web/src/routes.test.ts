import { describe, expect, it } from "vitest"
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
