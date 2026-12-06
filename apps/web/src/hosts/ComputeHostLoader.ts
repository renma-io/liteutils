import { Component } from "effect/ui"
import type { ComputeDefinition, Fields } from "@liteutils/toolkit"
import { loadToolDefinition } from "@liteutils/tools-catalog"

type ComputeHostLazy = ReturnType<typeof createComputeHostLazy>

const lazyHosts = new Map<string, ComputeHostLazy>()

const asComputeDefinition = (value: unknown): ComputeDefinition<Fields> => {
  // The catalog registry is generated from the same definitions and the
  // generated index already promised `kind: compute` for this slug. The guard
  // keeps a broken catalog build from rendering a random module as a host.
  if (
    typeof value !== "object" ||
    value === null ||
    !("meta" in value) ||
    !("compute" in value) ||
    typeof value.compute !== "function"
  ) {
    throw new Error("The catalog did not return a compute definition.")
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
  return value as ComputeDefinition<Fields>
}

const createComputeHostLazy = (slug: string) =>
  Component.lazy(`ComputeHost:${slug}`, async () => {
    const [definition, host] = await Promise.all([
      loadToolDefinition(slug),
      import("./ComputeHost.ts"),
    ])
    return host.makeComputeHost(asComputeDefinition(definition), slug)
  })

/**
 * One lazy host per compute slug. Its load resolves the definition through
 * `generated/registry.ts` and then builds the synchronous view, so the server
 * waits for the definition and prerenders its default result.
 */
export const computeHostFor = (slug: string): ComputeHostLazy => {
  const cached = lazyHosts.get(slug)
  if (cached !== undefined) return cached
  const host = createComputeHostLazy(slug)
  lazyHosts.set(slug, host)
  return host
}

/** Warm the host and its implementation before hydration. */
export const preloadComputeHost = (slug: string): Promise<void> => computeHostFor(slug).preload()
