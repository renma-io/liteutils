import { describe, expectTypeOf, it } from "vitest"
import type { View } from "effect/ui"
import { ToolResultView } from "./ToolResultView.ts"

describe("ToolResultView", () => {
  it("adds no service requirements to the tool page", () => {
    expectTypeOf<View.Requirements<ReturnType<typeof ToolResultView>>>().toEqualTypeOf<never>()
  })
})
