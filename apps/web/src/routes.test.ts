import { describe, expect, it } from "vitest"
import { AppRoute, PRERENDER_PATHS } from "./routes.ts"

describe("the development block gallery route", () => {
  it("exists in the router but is never prerendered", () => {
    expect(AppRoute.print(AppRoute.Dev())).toBe("/dev/blocks")
    expect(PRERENDER_PATHS).not.toContain("/dev/blocks")
    expect(PRERENDER_PATHS).not.toContain("/dev/blocks/")
  })
})
