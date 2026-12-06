import type { ImplementationId } from "./generated/registry.ts"
import { TOOL_REGISTRY } from "./generated/registry.ts"

export type { ImplementationId }
export { TOOL_REGISTRY }

/**
 * Load one generated implementation by id. The worker host receives the id over
 * `postMessage`, so keep the string boundary check here instead of at each
 * caller.
 */
export const loadRegistered = async (implId: string): Promise<{ readonly default: unknown }> => {
  if (!(implId in TOOL_REGISTRY)) {
    throw new Error(`No implementation is registered for “${implId}”.`)
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked against the generated registry keys above
  return TOOL_REGISTRY[implId as ImplementationId].load()
}
