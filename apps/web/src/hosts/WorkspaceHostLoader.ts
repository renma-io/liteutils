import { Component } from "effect/ui"
import { getTool, loadToolDefinition } from "@liteutils/tools-catalog"
import { asWorkspaceDefinition } from "./workspaceValues.ts"

type WorkspaceHostLazy = ReturnType<typeof createWorkspaceHostLazy>

const lazyHosts = new Map<string, WorkspaceHostLazy>()

const createWorkspaceHostLazy = (slug: string) =>
  Component.lazy(`WorkspaceHost:${slug}`, async () => {
    const [definition, host] = await Promise.all([
      loadToolDefinition(slug),
      import("./WorkspaceHost.ts"),
    ])
    if (definition === undefined) {
      throw new Error(`The catalog has no workspace implementation for “${slug}”.`)
    }
    return host.makeWorkspaceHost(asWorkspaceDefinition(definition), slug, {
      tool: getTool(slug),
    })
  })

/**
 * One lazy host per workspace slug. The definition, the host and the workspace
 * component load only when a workspace page is opened.
 */
export const workspaceHostFor = (slug: string): WorkspaceHostLazy => {
  const cached = lazyHosts.get(slug)
  if (cached !== undefined) return cached
  const host = createWorkspaceHostLazy(slug)
  lazyHosts.set(slug, host)
  return host
}

/** Warm the host and its implementation before hydration. */
export const preloadWorkspaceHost = (slug: string): Promise<void> =>
  workspaceHostFor(slug).preload()
