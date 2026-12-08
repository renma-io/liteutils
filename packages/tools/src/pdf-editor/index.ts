import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * The page cards, notes and preview are the editor. There is no batch: the
 * clicked note positions and the visible page order live only in the
 * workspace, so they cannot be a recipe step or a stack item.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
})
