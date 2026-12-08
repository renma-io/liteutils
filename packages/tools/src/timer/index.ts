import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The clock runs in the workspace component while the tab is visible. There
 * is no batch: a countdown is a live session, not a file transform.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
