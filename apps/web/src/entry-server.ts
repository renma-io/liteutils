import { Layer } from "effect"
import { layerHttp } from "effect/ui/html/HtmlServerHttp"
import { document } from "virtual:effect/ui/document"
import { PrerenderStatic } from "@liteutils/services/layers/PrerenderStatic"
import { App, preloadRoute, preloadToolDetails } from "./App.ts"
import { StageFiles } from "./commands/StageFiles.ts"
import { StageSample } from "./commands/StageSample.ts"
import { CopyText } from "./commands/CopyText.ts"
import { DownloadSvgPng } from "./commands/DownloadSvgPng.ts"
import {
  DeskClear,
  DeskDelete,
  DeskDownload,
  DeskEvict,
  DeskList,
  DeskPin,
  DeskPreview,
  DeskPreviewClose,
  DeskRename,
  DeskSave,
  DeskSaveArtifacts,
  DeskStageFile,
} from "./commands/Desk.ts"
import { StackRun } from "./commands/Stack.ts"
import { RecipeDelete, RecipeList, RecipeRun, RecipeSave } from "./commands/Recipe.ts"
import {
  HistoryClear,
  HistoryList,
  HistoryRecordFile,
  HistoryRecordTool,
} from "./commands/History.ts"
import { PwaLifecycleStatic } from "./layers/PwaLifecycleActor.ts"
import { StackRuntimeStatic } from "./stacks/stackQueueHost.ts"
import { AppRoute, PRERENDER_PATHS } from "./routes.ts"
import { ALL_RECIPE_SLUGS } from "@liteutils/tools-catalog"

// Lazy pages must be resident before the prerender request runs, so their
// HTML is complete rather than the loading fallback. The browser entry uses
// the same `preloadRoute` for the route it hydrates.
await Promise.all([
  preloadRoute(AppRoute.Home()),
  preloadRoute(AppRoute.Favorites()),
  preloadRoute(AppRoute.Recent()),
  preloadRoute(AppRoute.Privacy()),
  preloadRoute(AppRoute.Recipes()),
  preloadToolDetails(),
  ...ALL_RECIPE_SLUGS.map((slug) => preloadRoute(AppRoute.RecipeBuiltin({ params: { slug } }))),
  ...(import.meta.env.MODE === "e2e" ? [preloadRoute(AppRoute.DevStacks())] : []),
])

/**
 * The plugin imports this module in Node to read `prerender`, then requests
 * every path with HtmlServer.Static = true. The default Layer adds the app's
 * routes to HttpRouter and renders each request.
 */
const Pages = layerHttp(App, {
  routes: AppRoute,
  document,
  budget: "250 millis",
  status: (route, _rendered) => (route._tag === "NotFound" ? 404 : 200),
})

/**
 * Build the static capability set once, then let the staged-file command use
 * that same instance. The tool pipeline actor is provided per tool page, so
 * it inherits these services when the page mounts.
 */
const Runtime = Layer.mergeAll(
  StageFiles.layer,
  StageSample.layer,
  CopyText.layer,
  DownloadSvgPng.layer,
  DeskList.layer,
  DeskSave.layer,
  DeskDelete.layer,
  DeskRename.layer,
  DeskPin.layer,
  DeskClear.layer,
  DeskDownload.layer,
  DeskStageFile.layer,
  DeskSaveArtifacts.layer,
  DeskEvict.layer,
  DeskPreview.layer,
  DeskPreviewClose.layer,
  HistoryList.layer,
  HistoryRecordFile.layer,
  HistoryRecordTool.layer,
  HistoryClear.layer,
  StackRun.layer,
  RecipeList.layer,
  RecipeSave.layer,
  RecipeDelete.layer,
  RecipeRun.layer,
).pipe(Layer.provideMerge(Layer.mergeAll(PrerenderStatic, PwaLifecycleStatic, StackRuntimeStatic)))

export default Pages.pipe(Layer.provide(Runtime))

export const prerender = PRERENDER_PATHS
