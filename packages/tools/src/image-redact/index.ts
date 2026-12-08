import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The editor owns the image while it is open and there is deliberately no
 * batch: a chosen box is viewport state, not a saved field, so turning it
 * into a recipe step would quietly drop the redaction targets.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
