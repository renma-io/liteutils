import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The inspector is the document listener; there is no batch because a live
 * keystroke stream is not a file transform.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
