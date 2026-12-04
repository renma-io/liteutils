import type { CategoryId } from "@liteutils/domain"
import { TOOL_MANIFESTS } from "./index.ts"
import type { ToolModule } from "./index.ts"

export interface ToolModuleChunk {
  readonly toolModules: Readonly<Record<string, ToolModule>>
}

export type ToolModuleLoader = () => Promise<ToolModuleChunk>

/**
 * One lazy chunk per engine/category family, not one chunk per tool. Vite emits
 * a handful of well-sized files instead of 144 HTTP waterfalls.
 */
const loadersByCategory: Readonly<Record<CategoryId, ToolModuleLoader>> = {
  pdf: () => import("./impl/pdf.ts"),
  image: () => import("./impl/image.ts"),
  video: () => import("./impl/media.ts"),
  audio: () => import("./impl/media.ts"),
  developer: () => import("./impl/developer.ts"),
  data: () => import("./impl/misc.ts"),
  text: () => import("./impl/text.ts"),
  design: () => import("./impl/misc.ts"),
  business: () => import("./impl/misc.ts"),
  student: () => import("./impl/text.ts"),
  crypto: () => import("./impl/misc.ts"),
  utilities: () => import("./impl/misc.ts"),
}

export const TOOL_LOADERS: Readonly<Record<string, ToolModuleLoader>> = Object.fromEntries(
  TOOL_MANIFESTS.map((tool) => [tool.slug, loadersByCategory[tool.primaryCategory]]),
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
