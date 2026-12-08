import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The slideshow is the whole tool. It has no batch: the interactive page turns
 * and full-screen state cannot be expressed as a one-shot file transform, and
 * it produces no new file.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
