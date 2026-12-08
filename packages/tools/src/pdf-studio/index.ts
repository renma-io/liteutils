import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The page cards, preview and multi-file list are the studio. There is no
 * batch: the visible card order and per-card rotations live only in the
 * workspace, so they cannot be a recipe step or a stack item.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
