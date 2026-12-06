import { Component } from "effect/ui"
import { getTool, loadToolDefinition } from "@liteutils/tools-catalog"
import { asJobDefinition } from "../workers/jobValues.ts"

type JobHostLazy = ReturnType<typeof createJobHostLazy>

const lazyHosts = new Map<string, JobHostLazy>()

const createJobHostLazy = (slug: string) =>
  Component.lazy(`JobHost:${slug}`, async () => {
    const [definition, host] = await Promise.all([loadToolDefinition(slug), import("./JobHost.ts")])
    if (definition === undefined) {
      throw new Error(`The catalog has no job implementation for “${slug}”.`)
    }
    return host.makeJobHost(asJobDefinition(definition), slug, { tool: getTool(slug) })
  })

/**
 * One lazy host per job slug. The definition and the host chunk load only
 * when a job page is opened; the eager route code stays small.
 */
export const jobHostFor = (slug: string): JobHostLazy => {
  const cached = lazyHosts.get(slug)
  if (cached !== undefined) return cached
  const host = createJobHostLazy(slug)
  lazyHosts.set(slug, host)
  return host
}

/** Warm the host and its implementation before hydration. */
export const preloadJobHost = (slug: string): Promise<void> => jobHostFor(slug).preload()
