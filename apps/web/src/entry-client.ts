// oxlint-disable-next-line import/no-unassigned-import -- global design system
import "./styles.css"
import { Effect, Layer } from "effect"
import { Router, type Renderer } from "effect/ui"
import { BrowserRouter, HtmlHydrate } from "effect/ui/html"
import { preloadToolModule } from "@liteutils/tools-catalog/loaders"
import { App } from "./App.ts"
import { WebLive } from "./layers/WebLive.ts"
import { AppRoute } from "./routes.ts"

const container = document.getElementById("app")
const stateElement = document.getElementById("state")

if (container === null) {
  throw new Error("The #app container is missing from the document.")
}

if (stateElement === null || stateElement.textContent === null) {
  throw new Error("The prerendered state payload is missing from the document.")
}

// The state is written by HtmlServer.serializeState, so this is a trusted
// same-document boundary rather than arbitrary network input.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const state = JSON.parse(stateElement.textContent) as Renderer.State

// Warm the current tool chunk before hydration so Component.lazy never flashes
// a fallback over prerendered chrome.
const toolMatch = /^\/tools\/([^/]+)\/?$/.exec(window.location.pathname)
if (toolMatch?.[1] !== undefined) {
  await preloadToolModule(decodeURIComponent(toolMatch[1]))
}

const RouterLive = BrowserRouter.layer({ routes: AppRoute })
const AppLive = HtmlHydrate.hydrate(App, Router.props(AppRoute), container, state)

Effect.runFork(Layer.launch(AppLive.pipe(Layer.provide(Layer.merge(WebLive, RouterLive)))))
