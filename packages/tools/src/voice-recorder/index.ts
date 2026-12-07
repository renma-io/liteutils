import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * Voice recording is acquisition, not a file transform: a recipe or stack has
 * no microphone to call. The meta declares `chain: false` and there is no
 * `batch`, so the catalog generates no ports and the planner never offers it.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
