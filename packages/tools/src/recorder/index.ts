import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * Live capture is acquisition: a recipe or stack has no screen, camera or
 * permission prompt to call. The meta declares `chain: false` and there is no
 * `batch`, so the catalog generates no ports and the planner never offers it.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
