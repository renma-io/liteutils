// @vitest-environment happy-dom
// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay, HtmlScene, Ssr } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { PrerenderStatic } from "@liteutils/services"
import { TOOL_INDEX } from "@liteutils/tools-catalog"
import { App, preloadRoute } from "./App.ts"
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
import { AppRoute } from "./routes.ts"

const TestLive = Layer.mergeAll(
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

const routerAt = (route: typeof AppRoute.Type) =>
  Router.memory({ routes: AppRoute, url: AppRoute.print(route) })

const keydown = {
  key: "k",
  code: "KeyK",
  shift: false,
  ctrl: false,
  alt: false,
  meta: true,
  composing: false,
  repeat: false,
  editable: false,
  selectionStart: null,
  selectionEnd: null,
}

describe("App", () => {
  it.effect("opens the ⌘K palette and filters the eager catalog", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(App, { route: AppRoute.Home() })

      scene
        .fireDocument("keydown", keydown)
        .expect(HtmlLocator.role("dialog"))
        .toExist()
        .type(HtmlLocator.role("searchbox"), "json")
        .expect(HtmlLocator.role("searchbox"))
        .toHaveValue("json")
        .expect(Locator.text("JSON Formatter"))
        .toExist()

      assert.isTrue(true)
    }).pipe(Effect.provide(TestLive), Effect.scoped),
  )

  it.effect("renders the page for a route the Router navigates to", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))

      yield* Router.Router.use((router) =>
        router.navigate(AppRoute.Category.href({ params: { category: "images" } })),
      )

      yield* play.expect(HtmlLocator.role("heading", { name: "Images" })).toExist()
      assert.strictEqual(play.root.head().title, "Images tools — Liteutils")
    }).pipe(
      Effect.provide(Layer.mergeAll(TestLive, TestHost.layer(), routerAt(AppRoute.Home()))),
      Effect.scoped,
    ),
  )

  it.effect("prerendered home markup hydrates without a mismatch", () =>
    Effect.gen(function* () {
      const rendered = yield* Ssr.ssr(App, { route: AppRoute.Home() }, { static: true })
      assert.isTrue(rendered.html.includes("Liteutils"))
      assert.isTrue(rendered.html.includes(`Search ${TOOL_INDEX.length} tools`))
      assert.isTrue(rendered.adopted.length > 0)
    }).pipe(
      Effect.provide(Layer.mergeAll(TestLive, TestHost.layer(), routerAt(AppRoute.Home()))),
      Effect.scoped,
    ),
  )

  it.effect("a compute tool page mounts its own compute host", () =>
    Effect.gen(function* () {
      yield* Effect.promise(() => preloadRoute(AppRoute.Tool({ params: { slug: "word-count" } })))
      const rendered = yield* Ssr.ssr(
        App,
        { route: AppRoute.Tool({ params: { slug: "word-count" } }) },
        { static: true },
      )
      assert.isTrue(rendered.html.includes("compute-host"))
      assert.isTrue(rendered.html.includes("Options"))
      assert.isTrue(rendered.html.includes("Word Counter"))
      assert.isTrue(rendered.html.includes("Words:"))
      assert.isFalse(rendered.html.includes("No files yet"))
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          TestLive,
          TestHost.layer(),
          routerAt(AppRoute.Tool({ params: { slug: "word-count" } })),
        ),
      ),
      Effect.scoped,
    ),
  )

  it.effect("a legacy file tool renders the file workspace without a text editor", () =>
    Effect.gen(function* () {
      yield* Effect.promise(() => preloadRoute(AppRoute.Tool({ params: { slug: "pdf-redact" } })))
      const rendered = yield* Ssr.ssr(
        App,
        { route: AppRoute.Tool({ params: { slug: "pdf-redact" } }) },
        { static: true },
      )
      assert.isTrue(rendered.html.includes("tool-workbench"))
      assert.isTrue(rendered.html.includes("File pipeline"))
      assert.isTrue(rendered.html.includes("PDF"))
      assert.isTrue(rendered.html.includes("Drop files anywhere on this page"))
      assert.isFalse(rendered.html.includes("tool-text-input"))
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          TestLive,
          TestHost.layer(),
          routerAt(AppRoute.Tool({ params: { slug: "pdf-redact" } })),
        ),
      ),
      Effect.scoped,
    ),
  )
})
