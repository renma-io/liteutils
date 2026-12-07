// oxlint-disable-next-line import/no-unassigned-import -- global design system
import "./styles.css"
import { Effect, Layer } from "effect"
import { Router, type Renderer } from "effect/ui"
import { BrowserRouter, HtmlHydrate } from "effect/ui/html"
import { getTool } from "@liteutils/tools-catalog"
import { registerSW } from "virtual:pwa-register"
import { App, preloadRecipeSearch, preloadRoute, preloadSearchPalette } from "./App.ts"
import { truncateChainTo } from "./flow/chainStorage.ts"
import { listFavorites, toggleFavorite } from "./favoritesStore.ts"
import { WebLive } from "./layers/WebLive.ts"
import { StackQueueHost } from "./stacks/stackQueueHost.ts"
import { AppRoute } from "./routes.ts"

type LiteutilsWindow = Window & {
  __liteutilsUpdateAvailable?: boolean
  __liteutilsInstallAvailable?: boolean
}

interface BeforeInstallPromptEvent extends Event {
  readonly prompt: () => Promise<void>
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed"
    readonly platform: string
  }>
}

const liteutilsWindow = window as LiteutilsWindow
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
let updateInProgress = false
let updateServiceWorker: (reload?: boolean) => Promise<void> = async () => {}

const registerOfflineShell = (): void => {
  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      liteutilsWindow.__liteutilsUpdateAvailable = true
      window.dispatchEvent(new Event("liteutils:update-available"))
    },
    onOfflineReady() {
      // Registration is optional (for example in browsers without service
      // worker support), so this is only a hint for other listeners.
      window.dispatchEvent(new Event("liteutils:offline-ready"))
    },
    onRegisterError(error) {
      console.warn("[liteutils] service worker registration failed", error)
    },
  })
}

// Registering the offline shell precaches every asset. Keep that work off the
// hydration path so the page becomes interactive first; the shell is still
// ready well before a person can go offline.
const registerWhenIdle = (): void => {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(registerOfflineShell, { timeout: 3000 })
  } else {
    window.setTimeout(registerOfflineShell, 1200)
  }
}

if (document.readyState === "complete") {
  registerWhenIdle()
} else {
  window.addEventListener("load", registerWhenIdle, { once: true })
}

// beforeinstallprompt is not in the DOM lib and may fire before the App's
// lifecycle actor has subscribed. Mirror the state on window so
// BrowserSignals can replay it to a late subscriber.
window.addEventListener("beforeinstallprompt", (event) => {
  // beforeinstallprompt is not in the DOM lib.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const installEvent = event as BeforeInstallPromptEvent
  if (typeof installEvent.prompt !== "function") return
  event.preventDefault()
  deferredInstallPrompt = installEvent
  liteutilsWindow.__liteutilsInstallAvailable = true
  window.dispatchEvent(new Event("liteutils:install-available"))
})

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null
  liteutilsWindow.__liteutilsInstallAvailable = false
  window.dispatchEvent(new Event("liteutils:app-installed"))
})

const activateUpdate = async (): Promise<void> => {
  if (updateInProgress) return
  updateInProgress = true
  try {
    await updateServiceWorker(true)
  } catch (error) {
    console.warn("[liteutils] service worker update failed", error)
  } finally {
    // A normal reload is enough: Desk files live in IndexedDB/OPFS and are not
    // touched by the update path.
    window.location.reload()
  }
}

const installApp = async (): Promise<void> => {
  const installEvent = deferredInstallPrompt
  if (installEvent === null) return
  deferredInstallPrompt = null
  try {
    await installEvent.prompt()
    await installEvent.userChoice
  } catch (error) {
    console.warn("[liteutils] install prompt failed", error)
  } finally {
    // The captured event is single-use. Hide the control until the browser
    // offers a fresh beforeinstallprompt (or appinstalled clears it for good).
    liteutilsWindow.__liteutilsInstallAvailable = false
    window.dispatchEvent(new Event("liteutils:app-installed"))
  }
}

const applyFavorites = (): void => {
  const favorites = new Set(listFavorites())
  for (const button of document.querySelectorAll("[data-favorite-tool]")) {
    if (!(button instanceof HTMLElement)) continue
    const slug = button.dataset["favoriteTool"]
    if (slug !== undefined) button.setAttribute("aria-pressed", String(favorites.has(slug)))
  }
}

document.addEventListener("click", (event) => {
  const target = event.target
  if (!(target instanceof Element)) return

  // A breadcrumb goes back to an earlier step with its result intact; drop
  // the steps after it before the router follows the link.
  const crumb = target.closest("[data-chain-crumb]")
  if (crumb !== null) {
    const id = crumb.getAttribute("data-chain-crumb")
    if (id !== null) truncateChainTo(id)
    return
  }

  const favorite = target.closest("[data-favorite-tool]")
  if (favorite !== null) {
    event.preventDefault()
    const slug = favorite.getAttribute("data-favorite-tool")
    if (slug !== null) {
      favorite.setAttribute("aria-pressed", String(toggleFavorite(slug)))
    }
    return
  }

  const share = target.closest("[data-copy-link]")
  if (share !== null) {
    event.preventDefault()
    const status = document.querySelector("[data-copy-status]")
    void navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        if (status !== null) status.textContent = "Link copied to the clipboard."
      })
      .catch(() => {
        if (status !== null) status.textContent = "The link could not be copied."
      })
    return
  }

  if (target.closest("[data-theme-toggle]") !== null) {
    event.preventDefault()
    const root = document.documentElement
    const next = root.dataset.theme === "dark" ? "light" : "dark"
    root.dataset.theme = next
    try {
      localStorage.setItem("liteutils-theme", next)
    } catch {
      // Storage can be unavailable (private mode, embedded views). The theme
      // still applies for this page; it just will not persist.
    }
    return
  }

  if (target.closest("[data-update-app]") !== null) {
    event.preventDefault()
    void activateUpdate()
    return
  }

  if (target.closest("[data-dismiss-update]") !== null) {
    event.preventDefault()
    liteutilsWindow.__liteutilsUpdateAvailable = false
    window.dispatchEvent(new Event("liteutils:dismiss-update"))
    return
  }

  if (target.closest("[data-install-app]") !== null) {
    event.preventDefault()
    void installApp()
  }
})

const container = document.getElementById("app")
const stateElement = document.getElementById("state")

if (container === null) {
  throw new Error("The #app container is missing from the document.")
}

if (stateElement === null || stateElement.textContent === null) {
  throw new Error("The prerendered state payload is missing from the document.")
}

applyFavorites()

// The state is written by HtmlServer.serializeState, so this is a trusted
// same-document boundary rather than arbitrary network input.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const state = JSON.parse(stateElement.textContent) as Renderer.State

// Warm the current page chunk and tool chunk before hydration so neither lazy
// fallback flashes over prerendered chrome. In-app navigation still loads
// chunks on demand.
const toolMatch = /^\/tools\/([^/]+)\/?$/.exec(window.location.pathname)
const path = window.location.pathname
if (toolMatch?.[1] !== undefined) {
  const slug = decodeURIComponent(toolMatch[1])
  const tool = getTool(slug)
  if (tool?.kind === "compute") {
    await preloadRoute(AppRoute.Tool({ params: { slug } }))
  } else if ((tool?.kind === "job" || tool?.kind === "workspace") && tool.impl !== "legacy") {
    await preloadRoute(AppRoute.Tool({ params: { slug } }))
  } else {
    const { preloadToolModule } = await import("@liteutils/tools-catalog/loaders")
    await Promise.all([preloadToolModule(slug), preloadRoute(AppRoute.Tool({ params: { slug } }))])
  }
} else if (path === "/" || path === "/index.html") {
  await preloadRoute(AppRoute.Home())
} else if (path === "/favorites" || path === "/favorites/") {
  await preloadRoute(AppRoute.Favorites())
} else if (path === "/recent" || path === "/recent/") {
  await preloadRoute(AppRoute.Recent())
} else if (path === "/privacy" || path === "/privacy/") {
  await preloadRoute(AppRoute.Privacy())
} else if (path === "/desk" || path === "/desk/") {
  await preloadRoute(AppRoute.Desk())
} else if (path === "/stacks" || path === "/stacks/") {
  await preloadRoute(AppRoute.Stacks())
} else if (/^\/stacks\/[^/]+\/?$/.test(path)) {
  const id = decodeURIComponent(path.split("/").filter(Boolean)[1] ?? "")
  await preloadRoute(AppRoute.StackDetail({ params: { id } }))
} else if (path === "/recipes" || path === "/recipes/") {
  await preloadRoute(AppRoute.Recipes())
} else if (path === "/recipes/new" || path === "/recipes/new/") {
  await preloadRoute(AppRoute.RecipeNew())
} else if (/^\/recipes\/edit\/[^/]+\/?$/.test(path)) {
  const id = decodeURIComponent(path.split("/").filter(Boolean)[2] ?? "")
  await preloadRoute(AppRoute.RecipeEdit({ params: { id } }))
} else if (/^\/recipes\/mine\/[^/]+\/edit\/?$/.test(path)) {
  const id = decodeURIComponent(path.split("/").filter(Boolean)[2] ?? "")
  await preloadRoute(AppRoute.RecipeMineEdit({ params: { id } }))
} else if (/^\/recipes\/mine\/[^/]+\/?$/.test(path)) {
  const id = decodeURIComponent(path.split("/").filter(Boolean)[2] ?? "")
  await preloadRoute(AppRoute.RecipeMine({ params: { id } }))
} else if (/^\/recipes\/[^/]+\/?$/.test(path)) {
  const slug = decodeURIComponent(path.split("/").filter(Boolean)[1] ?? "")
  await preloadRoute(AppRoute.RecipeBuiltin({ params: { slug } }))
} else if (import.meta.env.DEV && (path === "/dev/blocks" || path === "/dev/blocks/")) {
  await preloadRoute(AppRoute.Dev())
} else if (import.meta.env.DEV && (path === "/dev/fields" || path === "/dev/fields/")) {
  await preloadRoute(AppRoute.DevFields())
} else if (import.meta.env.DEV && (path === "/dev/job" || path === "/dev/job/")) {
  await preloadRoute(AppRoute.DevJob())
} else if (
  (import.meta.env.DEV || import.meta.env.MODE === "e2e") &&
  (path === "/dev/stacks" || path === "/dev/stacks/")
) {
  await preloadRoute(AppRoute.DevStacks())
}

const RouterLive = BrowserRouter.layer({ routes: AppRoute })
const AppLive = HtmlHydrate.hydrate(App, Router.props(AppRoute), container, state)

// The app and the stack queue share one WebLive build, so a stack job and a
// tool page use the same worker pool (one slot stays foreground). The queue's
// machine and store are dynamic imports; this merge only adds the host layer.
const ServiceLive = Layer.merge(WebLive, RouterLive)
const ClientLive = AppLive.pipe(Layer.provideMerge(StackQueueHost), Layer.provide(ServiceLive))

Effect.runFork(Layer.launch(ClientLive))

// The first ⌘K press should open the palette, not a blank lazy fallback. The
// local recipe rows are warmed at the same time so search and the tool-page
// recipe list do not race hydration.
void preloadSearchPalette()
void preloadRecipeSearch()
