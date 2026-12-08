import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The viewer owns which image is shown and at what zoom. There is no batch:
 * the tool has no output beyond the screen, so turning it into a recipe step
 * would produce nothing to pass on.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
