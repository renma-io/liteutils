import type { LegacyDrawerId } from "@liteutils/domain"
import rawLegacyCompat from "./generated/legacy-compat.json"
import type { ToolModule } from "./index.ts"

export interface ToolModuleChunk {
  readonly toolModules: Readonly<Record<string, ToolModule>>
}

export type ToolModuleLoader = () => Promise<ToolModuleChunk>

/**
 * One lazy chunk per drawer, not one chunk per tool. Vite emits twelve
 * well-sized files instead of one HTTP request per tool.
 */
const loadersByCategory: Readonly<Record<LegacyDrawerId, ToolModuleLoader>> = {
  paperwork: () => import("./impl/pdf.ts"),
  snapshots: () => import("./impl/image.ts"),
  motion: () => import("./impl/media.ts"),
  code: () => import("./impl/code.ts"),
  words: () => import("./impl/text.ts"),
  studio: () => import("./impl/studio.ts"),
  ledger: () => import("./impl/ledger.ts"),
  desk: () => import("./impl/desk.ts"),
  signal: () => import("./impl/signal.ts"),
  everyday: () => import("./impl/everyday.ts"),
  kitchen: () => import("./impl/kitchen.ts"),
  body: () => import("./impl/body.ts"),
}

const legacyLoaders = Object.fromEntries(
  (
    rawLegacyCompat as unknown as ReadonlyArray<
      readonly [string, string, string, string, string, LegacyDrawerId]
    >
  ).map(([slug, , , , , drawer]) => [slug, drawer]),
)

export const TOOL_LOADERS: Readonly<Record<string, ToolModuleLoader>> = Object.fromEntries(
  Object.entries(legacyLoaders).map(([slug, drawer]) => [slug, loadersByCategory[drawer]]),
)

const moduleCache = new WeakMap<ToolModuleLoader, Promise<ToolModuleChunk>>()

const loadChunk = (slug: string): Promise<ToolModuleChunk> => {
  const loader = TOOL_LOADERS[slug]
  if (loader === undefined) {
    return Promise.reject(new Error(`No tool loader is registered for ${slug}.`))
  }
  const cached = moduleCache.get(loader)
  if (cached !== undefined) return cached
  const chunk = loader()
  moduleCache.set(loader, chunk)
  return chunk
}

export const loadToolModule = async (slug: string): Promise<ToolModule | undefined> => {
  try {
    const chunk = await loadChunk(slug)
    return chunk.toolModules[slug]
  } catch {
    return undefined
  }
}

/**
 * Call before hydration when the current URL is a tool page. The chunk is
 * already warm, so the hydrated view never flashes a lazy fallback.
 */
export const preloadToolModule = async (slug: string): Promise<void> => {
  await loadChunk(slug)
}
