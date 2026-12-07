import { ByteSize, Effect, Schema, Stream } from "effect"
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlHead, HtmlSubscription } from "effect/ui/html"
import { FileDrop } from "effect/ui/kit"
import { inputModeUsesFiles } from "@liteutils/domain"
import {
  CATEGORIES,
  TOOL_MANIFESTS,
  getCategory,
  getRecipe,
  getTool,
} from "@liteutils/tools-catalog"
import { subscribeSnapshots } from "@liteutils/ui-bridge"
import { StageFiles } from "./commands/StageFiles.ts"
import { CHAIN_CHANGED_EVENT, CHAIN_FILES_EVENT, chainSummary } from "./flow/chainStorage.ts"
import { FAVORITES_CHANGED_EVENT, listFavorites } from "./favoritesStore.ts"
import { HISTORY_CHANGED_EVENT, listHistory, HistoryState } from "./historyStore.ts"
import { preloadLegacyHost } from "./hosts/LegacyHost.ts"
import { preloadComputeHost } from "./hosts/ComputeHostLoader.ts"
import { preloadJobHost } from "./hosts/JobHostLoader.ts"
import { JOB_FILES_EVENT, type JobFilesEventDetail } from "./hosts/jobEvents.ts"
import { Icon } from "./Icon.ts"
import { PwaLifecycle } from "./layers/PwaLifecycleActor.ts"
import { AllToolsPage } from "./pages/AllToolsPage.ts"
import { CategoryPage } from "./pages/CategoryPage.ts"
import { HomePage, preloadHomeDrop } from "./pages/HomePage.ts"
import { NotFoundPage } from "./pages/NotFoundPage.ts"
import { ToolPage } from "./pages/ToolPage.ts"
import { RECIPES_CHANGED_EVENT } from "./recipes/events.ts"
import { RECIPE_FILES_EVENT, type RecipeFilesEventDetail } from "./recipes/runEvents.ts"
import { RecipeSearchEntry } from "./recipes/types.ts"
import { AppRoute } from "./routes.ts"
import {
  PALETTE_CLOSE_EVENT,
  PALETTE_QUERY_EVENT,
  PALETTE_SUBMIT_EVENT,
} from "./search/paletteEvents.ts"
import { rankCategories, rankRecipes, rankTools } from "./search/ranking.ts"
import { MobileNav } from "./shell/MobileNav.ts"
import { Sidebar } from "./shell/Sidebar.ts"
import { Button, buttonClassName } from "./ui/index.ts"

const DeskPageLazy = Component.lazy("DeskPage", () =>
  import("./pages/DeskPage.ts").then((module) => module.DeskPage),
)
const FavoritesPageLazy = Component.lazy("FavoritesPage", () =>
  import("./pages/FavoritesPage.ts").then((module) => module.FavoritesPage),
)
const RecentPageLazy = Component.lazy("RecentPage", () =>
  import("./pages/RecentPage.ts").then((module) => module.RecentPage),
)
const PrivacyPageLazy = Component.lazy("PrivacyPage", () =>
  import("./pages/PrivacyPage.ts").then((module) => module.PrivacyPage),
)
const StacksInboxLazy = Component.lazy("StacksInbox", () =>
  import("./pages/StacksInbox.ts").then((module) => module.StacksInbox),
)
const StackDetailLazy = Component.lazy("StackDetail", () =>
  import("./pages/StackDetail.ts").then((module) => module.StackDetail),
)
const StackTrayLazy = Component.lazy("StackTray", () =>
  import("./shell/StackTray.ts").then((module) => module.StackTray),
)
const SearchPaletteLazy = Component.lazy("SearchPalette", () =>
  import("./search/SearchPalette.ts").then((module) => module.SearchPalette),
)
const recipePages = () => import("./pages/RecipePages.ts")
const RecipeLibraryLazy = Component.lazy("RecipesLibrary", () =>
  recipePages().then((module) => module.RecipesLibrary),
)
const RecipeRunPageLazy = Component.lazy("RecipeRunPage", () =>
  recipePages().then((module) => module.RecipeRunPage),
)
const RecipeEditorPageLazy = Component.lazy("RecipeEditorPage", () =>
  import("./pages/RecipeEditorPage.ts").then((module) => module.RecipeEditorPage),
)
/**
 * The blocks gallery is development-only. Keep the lazy import inside the
 * condition so a production build has no chunk for it at all.
 */
const DevRouteLazy = import.meta.env.DEV
  ? Component.lazy("DevRoute", () => import("./dev/DevRoute.ts").then((module) => module.DevRoute))
  : undefined
const DevFieldsRouteLazy = import.meta.env.DEV
  ? Component.lazy("DevFieldsRoute", () =>
      import("./dev/DevFieldsRoute.ts").then((module) => module.DevFieldsRoute),
    )
  : undefined
const DevJobRouteLazy = import.meta.env.DEV
  ? Component.lazy("DevJobRoute", () =>
      import("./dev/DevJobRoute.ts").then((module) => module.DevJobPage),
    )
  : undefined
const DevStacksRouteLazy =
  import.meta.env.DEV || import.meta.env.MODE === "e2e"
    ? Component.lazy("DevStacksRoute", () =>
        import("./dev/DevStacksPage.ts").then((module) => module.DevStacksPage),
      )
    : undefined

/**
 * The shell's FileDrop sees files before a route can. New job pages need the
 * actual `File` values, so they get a CustomEvent instead of the route model;
 * the job host stages, inspects and removes them itself.
 */
const DispatchJobFiles = Command.make(
  "DispatchJobFiles",
  {
    args: {
      slug: Schema.String,
      files: Schema.Array(Schema.instanceOf(File)),
    },
  },
  ({ slug, files }) =>
    Effect.sync(() => {
      if (typeof document === "undefined") return Component.noop
      const detail: JobFilesEventDetail = { slug, files: [...files] }
      document.dispatchEvent(new CustomEvent<JobFilesEventDetail>(JOB_FILES_EVENT, { detail }))
      return Component.noop
    }),
)

const DispatchRecipeFiles = Command.make(
  "DispatchRecipeFiles",
  {
    args: {
      id: Schema.String,
      files: Schema.Array(Schema.instanceOf(File)),
    },
  },
  ({ id, files }) =>
    Effect.sync(() => {
      if (typeof document === "undefined") return Component.noop
      const detail: RecipeFilesEventDetail = { id, files: [...files] }
      document.dispatchEvent(
        new CustomEvent<RecipeFilesEventDetail>(RECIPE_FILES_EVENT, { detail }),
      )
      return Component.noop
    }),
)

const jobSlugFor = (route: typeof AppRoute.Type): string | undefined => {
  if (route._tag === "DevJob") return "dev-job"
  if (route._tag !== "Tool") return undefined
  const tool = getTool(route.params.slug)
  return tool?.kind === "job" && tool.impl !== "legacy" ? tool.slug : undefined
}

/** Load the ⌘K chunk before it is first opened (tests and idle warm-up). */
export const preloadSearchPalette = (): Promise<void> => SearchPaletteLazy.preload()

/**
 * Recipe rows come from localStorage, so they are not in the SSR payload. Warm
 * their chunk at startup; the App's recipe-search subscription consumes the
 * same module, and ⌘K and tool pages then have rows on first use.
 */
export const preloadRecipeSearch = (): Promise<void> =>
  import("./recipes/searchEntries.ts").then(() => undefined)

/**
 * The browser entry calls this before hydrating a prerendered route, so the
 * page module is ready before the router adopts the server's nodes. In-app
 * navigation still uses the lazy fallback while the chunk arrives.
 */
export const preloadRoute = (route: typeof AppRoute.Type): Promise<void> => {
  switch (route._tag) {
    case "Home":
      return preloadHomeDrop()
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.kind === "compute"
        ? preloadComputeHost(tool.slug)
        : tool?.kind === "job" && tool.impl !== "legacy"
          ? preloadJobHost(tool.slug)
          : preloadLegacyHost()
    }
    case "Desk":
      return DeskPageLazy.preload()
    case "Favorites":
      return FavoritesPageLazy.preload()
    case "Recent":
      return RecentPageLazy.preload()
    case "Privacy":
      return PrivacyPageLazy.preload()
    case "Stacks":
      return StacksInboxLazy.preload()
    case "StackDetail":
      return StackDetailLazy.preload()
    case "Recipes":
      return RecipeLibraryLazy.preload()
    case "RecipeMine":
    case "RecipeBuiltin":
      return RecipeRunPageLazy.preload()
    case "RecipeNew":
    case "RecipeEdit":
    case "RecipeMineEdit":
      return RecipeEditorPageLazy.preload()
    case "Dev":
      return import.meta.env.DEV && DevRouteLazy !== undefined
        ? DevRouteLazy.preload()
        : Promise.resolve()
    case "DevFields":
      return import.meta.env.DEV && DevFieldsRouteLazy !== undefined
        ? DevFieldsRouteLazy.preload()
        : Promise.resolve()
    case "DevJob":
      return import.meta.env.DEV && DevJobRouteLazy !== undefined
        ? DevJobRouteLazy.preload()
        : Promise.resolve()
    case "DevStacks":
      return DevStacksRouteLazy !== undefined ? DevStacksRouteLazy.preload() : Promise.resolve()
    default:
      return Promise.resolve()
  }
}

const pageFallback = (h: Html.H<Message>) =>
  h.div
    .class("page")
    .children(
      h.p
        .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
        .children("Loading"),
      h.p.class("m-0 text-sm text-ink-3").children("Opening this page from the local shell."),
    )

const devPage = (h: Html.H<Message>) =>
  import.meta.env.DEV && DevRouteLazy !== undefined
    ? DevRouteLazy(h, { fallback: () => pageFallback(h) })
    : NotFoundPage(h)

const devFieldsPage = (h: Html.H<Message>) =>
  import.meta.env.DEV && DevFieldsRouteLazy !== undefined
    ? DevFieldsRouteLazy(h, { fallback: () => pageFallback(h) })
    : NotFoundPage(h)

const devJobPage = (h: Html.H<Message>) =>
  import.meta.env.DEV && DevJobRouteLazy !== undefined
    ? DevJobRouteLazy(h, { fallback: () => pageFallback(h) })
    : NotFoundPage(h)

const devStacksPage = (h: Html.H<Message>) =>
  DevStacksRouteLazy !== undefined
    ? DevStacksRouteLazy(h, { fallback: () => pageFallback(h) })
    : NotFoundPage(h)

const canonicalPath = (route: typeof AppRoute.Type): string =>
  (route._tag === "Dev" ||
    route._tag === "DevFields" ||
    route._tag === "DevJob" ||
    route._tag === "DevStacks") &&
  !import.meta.env.DEV
    ? "/404"
    : pathOf(route)

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})

const ChainCrumb = Schema.Struct({
  id: Schema.String,
  tool: Schema.String,
  name: Schema.String,
})

/**
 * The shell validates its own serialized state. Recipe rows are produced by
 * the local store after hydration and never enter the SSR payload.
 */
const RecipeSearchRows = Schema.Array(RecipeSearchEntry)

const Model = Schema.Struct({
  route: AppRoute,
  paletteOpen: Schema.Boolean,
  paletteQuery: Schema.String,
  mobileNavOpen: Schema.Boolean,
  pwaOnline: Schema.Boolean,
  updateReady: Schema.Boolean,
  installAvailable: Schema.Boolean,
  staged: Schema.Array(StagedFile),
  /** The tab's active chain session, shown as the tool header breadcrumb. */
  chain: Schema.Array(ChainCrumb),
  toast: Schema.NullOr(Schema.String),
  /** Starred tool slugs, newest first; read from localStorage after mount. */
  favorites: Schema.Array(Schema.String),
  /** The local tool and file trail shown on `/recent`. */
  history: HistoryState,
  /** User and built-in recipe rows for ⌘K and tool-page recipe lists. */
  recipes: RecipeSearchRows,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ToggledPalette: {},
  ClosedPalette: {},
  PaletteQueryChanged: { query: Schema.String },
  PaletteSubmitted: {},
  OpenedMobileNav: {},
  ClosedMobileNav: {},
  PwaChanged: {
    online: Schema.Boolean,
    updateReady: Schema.Boolean,
    installAvailable: Schema.Boolean,
  },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(StagedFile) },
  ChainFilesStaged: { files: Schema.Array(StagedFile) },
  ChainChanged: { steps: Schema.Array(ChainCrumb) },
  FilesRejected: { reason: Schema.String },
  HomeToolChosen: { slug: Schema.String },
  DismissedToast: {},
  LocalListsLoaded: {
    favorites: Schema.Array(Schema.String),
    history: HistoryState,
  },
  RecipesLoaded: { recipes: RecipeSearchRows },
  RecipesChanged: {},
})
type Message = typeof Message.Type

const pathOf = (route: typeof AppRoute.Type): string => AppRoute.print(route)

/**
 * The two personal lists live only in this browser. The first subscription
 * reads them after hydration and the custom events below keep the shell and
 * the lists in sync while the visitor moves around.
 */
const localListsMessage = (): Message =>
  Message.LocalListsLoaded({ favorites: [...listFavorites()], history: listHistory() })

let loadRecipeEntries: (() => ReadonlyArray<RecipeSearchEntry>) | undefined

/**
 * Recipes are local and can pull the store, share codec and schemas, so they
 * are loaded in their own lazy chunk after hydration. A write in the editor or
 * a library import dispatches RECIPES_CHANGED_EVENT and reuses that loader.
 */
const recipeSearchEffect: Effect.Effect<Message> = Effect.tryPromise({
  try: () => import("./recipes/searchEntries.ts"),
  catch: () => undefined,
}).pipe(
  Effect.map((module) => {
    loadRecipeEntries = module.loadRecipeSearchEntries
    return Message.RecipesLoaded({
      recipes: [...module.loadRecipeSearchEntries()],
    })
  }),
  Effect.catchCause(() => Effect.succeed(Message.RecipesLoaded({ recipes: [] }))),
)

const titleOf = (route: typeof AppRoute.Type): string => {
  switch (route._tag) {
    case "Home":
      return `Liteutils — the local-first desk of ${TOOL_MANIFESTS.length} small tools`
    case "AllTools":
      return `All ${TOOL_MANIFESTS.length} tools — Liteutils`
    case "Favorites":
      return "Favorites — Liteutils"
    case "Recent":
      return "Recent — Liteutils"
    case "Privacy":
      return "Privacy — Liteutils"
    case "Category":
      return `${getCategory(route.params.category)?.name ?? "Category"} tools — Liteutils`
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool === undefined ? "Tool not found — Liteutils" : `${tool.name} — Liteutils`
    }
    case "Desk":
      return "The Desk — local file shelf — Liteutils"
    case "Stacks":
      return "Stacks — background runs — Liteutils"
    case "StackDetail":
      return "Stack — background run — Liteutils"
    case "Recipes":
      return "Recipes — saved tool chains — Liteutils"
    case "RecipeMine":
      return "Recipe — run a local tool chain — Liteutils"
    case "RecipeBuiltin": {
      const recipe = getRecipe(route.params.slug)
      return recipe === undefined ? "Recipe not found — Liteutils" : `${recipe.name} — Liteutils`
    }
    case "RecipeNew":
      return "New recipe — Liteutils"
    case "RecipeEdit":
    case "RecipeMineEdit":
      return "Edit recipe — Liteutils"
    case "Dev":
      return import.meta.env.DEV
        ? "Result block gallery (development) — Liteutils"
        : "Page not found — Liteutils"
    case "DevFields":
      return import.meta.env.DEV
        ? "Field gallery (development) — Liteutils"
        : "Page not found — Liteutils"
    case "DevJob":
      return import.meta.env.DEV
        ? "Job host fixture (development) — Liteutils"
        : "Page not found — Liteutils"
    case "DevStacks":
      return DevStacksRouteLazy === undefined
        ? "Page not found — Liteutils"
        : "Stack fixtures (development) — Liteutils"
    case "NotFound":
      return "Page not found — Liteutils"
    default:
      return "Liteutils"
  }
}

const descriptionOf = (route: typeof AppRoute.Type): string => {
  switch (route._tag) {
    case "Home":
      return `${TOOL_MANIFESTS.length} local-first tools across ${CATEGORIES.length} categories, from PDFs and images to recipes, text, and everyday math. Nothing is uploaded.`
    case "AllTools":
      return `Every live Liteutils tool page, grouped by category. ${TOOL_MANIFESTS.length} local-first tools that run in this browser.`
    case "Favorites":
      return "The tool pages you starred, kept in this browser's local storage and listed in the sidebar."
    case "Recent":
      return "Tool pages you opened and Desk files you touched, kept as a local trail in this browser."
    case "Privacy":
      return "How Liteutils keeps files in the browser: connect-src 'none', no analytics, offline assets and a local Desk."
    case "Category": {
      const category = getCategory(route.params.category)
      return category?.description ?? "Private browser tools by Liteutils."
    }
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.description ?? "This tool does not exist."
    }
    case "Desk":
      return "A local shelf for files that survives tool switches and reloads. Nothing is uploaded."
    case "Stacks":
      return "Batch many files through one local recipe, with per-file status and a ZIP result."
    case "Recipes":
      return "Save, rerun, and share chains of local tools. Your files never enter the recipe."
    case "RecipeMine":
      return "Run a saved chain of local tools on one input, with ask-on-run options and a background stack for batches."
    case "RecipeBuiltin": {
      const recipe = getRecipe(route.params.slug)
      return recipe?.description ?? "This public recipe does not exist."
    }
    case "RecipeNew":
      return "Build a chain of local tools. Every connection is checked before anything runs."
    case "RecipeEdit":
    case "RecipeMineEdit":
      return "Refine a saved chain of local tools. Your files never enter the recipe."
    case "Dev":
      return import.meta.env.DEV
        ? "Every typed result block from the toolkit, rendered by one ResultBlocks renderer. Development only."
        : "The page you requested does not exist."
    case "DevFields":
      return import.meta.env.DEV
        ? "Every FieldSpec control, with inline issues and keyboard operation. Development only."
        : "The page you requested does not exist."
    case "DevJob":
      return import.meta.env.DEV
        ? "A development-only job page that exercises the empty, running, cancelled, failed and done states. Development only."
        : "The page you requested does not exist."
    case "DevStacks":
      return DevStacksRouteLazy === undefined
        ? "The page you requested does not exist."
        : "Development-only stack fixtures that create real persisted queue records."
    case "NotFound":
      return "The page you requested does not exist."
    default:
      return "Private browser tools by Liteutils."
  }
}

const Footer = (h: Html.H<Message>) =>
  h.footer
    .class(
      "mx-auto flex w-full max-w-[1320px] flex-wrap justify-between gap-4 border-t border-hairline px-4 py-5 text-xs text-ink-3 sm:px-6",
    )
    .children(
      h.p.class("m-0").children("Liteutils · tools that stay on your device."),
      h.p
        .class("m-0")
        .children(
          "Effect v4 · effect/ui · @xstate/effect · static HTML · offline shell · ",
          h.a
            .class("text-ink-3 no-underline hover:text-ink hover:underline")
            .attr("href", "/privacy")
            .children("Privacy"),
        ),
    )

const Toast = (h: Html.H<Message>, model: Model) =>
  model.toast === null
    ? h.span.class("hidden")
    : h.div
        .class(
          "fixed bottom-5 right-5 z-[60] flex items-center gap-3 rounded-[var(--radius-field)] border border-hairline-2 bg-card px-4 py-2.5 text-sm text-ink shadow-pop",
        )
        .attr("role", "status")
        .children(
          h.span.children(model.toast),
          Button(h, {
            variant: "quiet",
            size: "sm",
            shape: "compact",
            onPress: Message.DismissedToast(),
          })
            .class("border border-hairline bg-card-2")
            .children("Dismiss"),
        )

const commandPalette = (h: Html.H<Message>, model: Model) =>
  model.paletteOpen
    ? SearchPaletteLazy(h, {
        props: {
          open: true,
          query: model.paletteQuery,
          recipes: model.recipes,
        },
        fallback: () => h.span.class("hidden"),
      })
    : null

const paletteRoute = (
  query: string,
  recipes: ReadonlyArray<RecipeSearchEntry>,
): typeof AppRoute.Type | undefined => {
  const tool = rankTools(query, 1)[0]
  if (tool !== undefined) return AppRoute.Tool({ params: { slug: tool.slug } })
  const recipe = rankRecipes(query, recipes, 1)[0]
  if (recipe !== undefined) {
    return recipe.builtin
      ? AppRoute.RecipeBuiltin({ params: { slug: recipe.id } })
      : AppRoute.RecipeMine({ params: { id: recipe.id } })
  }
  const category = rankCategories(query, 1)[0]
  return category === undefined
    ? undefined
    : AppRoute.Category({ params: { category: category.id } })
}

/**
 * The App keeps routing, the model and the layout composition. The shell and
 * pages below are pure views; the host for a tool page is chosen by kind and
 * currently always resolves to LegacyHost.
 */
export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Model,
  message: Message,
}).make({
  init: ($) => ({
    route: $.props.route,
    paletteOpen: false,
    paletteQuery: "",
    mobileNavOpen: false,
    pwaOnline: true,
    updateReady: false,
    installAvailable: false,
    staged: [],
    chain: [],
    toast: null,
    favorites: [],
    history: { tools: [], files: [] },
    recipes: [],
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "ChangedRoute":
        return {
          ...model,
          route: message.route,
          paletteOpen: false,
          paletteQuery: "",
          mobileNavOpen: false,
        }
      case "ToggledPalette":
        return {
          ...model,
          paletteOpen: !model.paletteOpen,
          paletteQuery: model.paletteOpen ? model.paletteQuery : "",
          mobileNavOpen: false,
        }
      case "ClosedPalette":
        return { ...model, paletteOpen: false, paletteQuery: "" }
      case "PaletteQueryChanged":
        return { ...model, paletteQuery: message.query }
      case "PaletteSubmitted": {
        const route = paletteRoute(model.paletteQuery, model.recipes)
        if (route === undefined) return model
        return $.set({
          ...model,
          paletteOpen: false,
          paletteQuery: "",
          mobileNavOpen: false,
        }).run(Router.Push.make({ route }).pipe(Command.asNoop))
      }
      case "OpenedMobileNav":
        return { ...model, mobileNavOpen: true }
      case "ClosedMobileNav":
        return { ...model, mobileNavOpen: false }
      case "PwaChanged":
        return {
          ...model,
          pwaOnline: message.online,
          updateReady: message.updateReady,
          installAvailable: message.installAvailable,
        }
      case "FilesPicked": {
        const jobSlug = jobSlugFor(model.route)
        if (jobSlug !== undefined) {
          return $.run(DispatchJobFiles.make({ slug: jobSlug, files: [...message.files] }))
        }
        const recipeId =
          model.route._tag === "RecipeMine"
            ? model.route.params.id
            : model.route._tag === "RecipeBuiltin"
              ? model.route.params.slug
              : undefined
        if (recipeId !== undefined) {
          return $.run(DispatchRecipeFiles.make({ id: recipeId, files: [...message.files] }))
        }
        return $.run(
          StageFiles.make({ files: message.files }).pipe(
            Command.map((files) =>
              Message.FilesStaged({
                files: files.map((file) => ({
                  id: file.id,
                  name: file.name,
                  size: file.size,
                })),
              }),
            ),
          ),
        )
      }
      case "FilesStaged":
        return {
          ...model,
          staged: [...model.staged, ...message.files],
          toast: `${message.files.length} file${message.files.length === 1 ? "" : "s"} staged locally. Nothing was uploaded.`,
        }
      case "ChainFilesStaged": {
        const known = new Set(model.staged.map((file) => file.id))
        const fresh = message.files.filter((file) => !known.has(file.id))
        if (fresh.length === 0) return model
        return { ...model, staged: [...model.staged, ...fresh] }
      }
      case "ChainChanged":
        return { ...model, chain: [...message.steps] }
      case "FilesRejected":
        return { ...model, toast: message.reason }
      case "HomeToolChosen": {
        if (getTool(message.slug) === undefined) return model
        return $.set({ ...model }).run(
          Router.Push.make({
            route: AppRoute.Tool({ params: { slug: message.slug } }),
          }).pipe(Command.asNoop),
        )
      }
      case "DismissedToast":
        return { ...model, toast: null }
      case "LocalListsLoaded":
        return { ...model, favorites: message.favorites, history: message.history }
      case "RecipesLoaded":
        return { ...model, recipes: [...message.recipes] }
      case "RecipesChanged":
        return loadRecipeEntries === undefined
          ? model
          : { ...model, recipes: [...loadRecipeEntries()] }
      default:
        return model
    }
  },
  head: ($) => [
    Head.title(titleOf($.model.route)),
    HtmlHead.meta({ name: "description", content: descriptionOf($.model.route) }),
    HtmlHead.meta({ property: "og:title", content: titleOf($.model.route) }),
    HtmlHead.meta({ property: "og:description", content: descriptionOf($.model.route) }),
    HtmlHead.meta({ property: "og:type", content: "website" }),
    HtmlHead.link({
      rel: "canonical",
      href: `https://liteutils.site${canonicalPath($.model.route)}`,
    }),
    HtmlHead.jsonLd({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Liteutils",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    }),
  ],
  subscriptions: ({ model }) => [
    // The builder runs when the stream starts, never during prerender, so the
    // first client read is the browser's localStorage and not the server's.
    Subscription.make("local-lists", 0, () => Stream.fromEffect(Effect.sync(localListsMessage))),
    Subscription.make("recipe-search", 0, () => Stream.fromEffect(recipeSearchEffect)),
    Subscription.make("chain-session", 0, () =>
      Stream.fromEffect(Effect.sync(() => Message.ChainChanged({ steps: [...chainSummary()] }))),
    ),
    HtmlSubscription.onCustomEvent(FAVORITES_CHANGED_EVENT, () => localListsMessage()),
    HtmlSubscription.onCustomEvent(HISTORY_CHANGED_EVENT, () => localListsMessage()),
    HtmlSubscription.onCustomEvent(RECIPES_CHANGED_EVENT, () => Message.RecipesChanged()),
    HtmlSubscription.onCustomEvent(PALETTE_QUERY_EVENT, (payload) =>
      typeof payload.detail === "string"
        ? Message.PaletteQueryChanged({ query: payload.detail })
        : undefined,
    ),
    HtmlSubscription.onCustomEvent(PALETTE_CLOSE_EVENT, () => Message.ClosedPalette()),
    HtmlSubscription.onCustomEvent(PALETTE_SUBMIT_EVENT, () => Message.PaletteSubmitted()),
    HtmlSubscription.onCustomEvent(CHAIN_CHANGED_EVENT, () =>
      Message.ChainChanged({ steps: [...chainSummary()] }),
    ),
    HtmlSubscription.onCustomEvent(CHAIN_FILES_EVENT, (payload) => {
      const detail: unknown = payload.detail
      if (typeof detail !== "object" || detail === null || !("files" in detail)) return undefined
      const files = (detail as { readonly files?: unknown }).files
      if (!Array.isArray(files)) return undefined
      const staged = files.flatMap((file) => {
        if (
          typeof file !== "object" ||
          file === null ||
          !("id" in file) ||
          !("name" in file) ||
          !("size" in file)
        ) {
          return []
        }
        const candidate = file as {
          readonly id?: unknown
          readonly name?: unknown
          readonly size?: unknown
        }
        return typeof candidate.id === "string" &&
          typeof candidate.name === "string" &&
          typeof candidate.size === "number"
          ? [{ id: candidate.id, name: candidate.name, size: candidate.size }]
          : []
      })
      return staged.length === 0 ? undefined : Message.ChainFilesStaged({ files: staged })
    }),
    Router.subscription(AppRoute, model.route, (route) => Message.ChangedRoute({ route })),
    HtmlSubscription.shortcuts([
      {
        key: "k",
        mod: true,
        whileTyping: true,
        message: Message.ToggledPalette(),
      },
    ]),
    subscribeSnapshots("pwa", PwaLifecycle, (snapshot) =>
      Message.PwaChanged({
        online: snapshot.context.online,
        updateReady: snapshot.context.updateReady,
        installAvailable: snapshot.context.installAvailable,
      }),
    ),
  ],
  view: (h, model) => {
    const route = model.route
    return FileDrop(h, {
      props: {
        multiple: true,
        maxSize: ByteSize.mebibytes(512),
      },
      onEmit: {
        Picked: ({ files }) => Message.FilesPicked({ files }),
        Rejected: ({ reason }) => Message.FilesRejected({ reason }),
      },
      view: (drop) => {
        const tool = route._tag === "Tool" ? getTool(route.params.slug) : undefined
        const page =
          route._tag === "Home"
            ? HomePage(h, {
                onOpenSearch: Message.ToggledPalette(),
                onToolChosen: (slug) => Message.HomeToolChosen({ slug }),
                onFilesStaged: (files) => Message.FilesStaged({ files: [...files] }),
                onFilesRejected: (reason) => Message.FilesRejected({ reason }),
                favorites: model.favorites,
                history: model.history,
              })
            : route._tag === "AllTools"
              ? AllToolsPage(h, { onOpenSearch: Message.ToggledPalette() })
              : route._tag === "Favorites"
                ? FavoritesPageLazy(h, {
                    props: { favorites: model.favorites },
                    fallback: () => pageFallback(h),
                  })
                : route._tag === "Recent"
                  ? RecentPageLazy(h, {
                      props: { history: model.history },
                      fallback: () => pageFallback(h),
                    })
                  : route._tag === "Privacy"
                    ? PrivacyPageLazy(h, { fallback: () => pageFallback(h) })
                    : route._tag === "Category"
                      ? CategoryPage(h, { categoryId: route.params.category })
                      : route._tag === "Tool"
                        ? ToolPage(h, {
                            slug: route.params.slug,
                            staged: model.staged,
                            chain: model.chain,
                            recipes: model.recipes,
                            favorite: model.favorites.includes(route.params.slug),
                            actions:
                              tool !== undefined && inputModeUsesFiles(tool.inputMode)
                                ? drop
                                    .trigger(h.button)
                                    .class(
                                      buttonClassName({
                                        variant: "secondary",
                                        size: "lg",
                                        shape: "compact",
                                      }),
                                    )
                                    .attr("aria-label", "Choose files")
                                    .attr("title", "Choose files")
                                    .children(
                                      Icon(h, "folder", "size-4"),
                                      h.span.children("Choose files"),
                                    )
                                : undefined,
                          })
                        : route._tag === "Desk"
                          ? DeskPageLazy(h, { fallback: () => pageFallback(h) })
                          : route._tag === "Stacks"
                            ? StacksInboxLazy(h, { fallback: () => pageFallback(h) })
                            : route._tag === "StackDetail"
                              ? StackDetailLazy(h, {
                                  props: { id: route.params.id },
                                  fallback: () => pageFallback(h),
                                })
                              : route._tag === "Recipes"
                                ? RecipeLibraryLazy(h, { fallback: () => pageFallback(h) })
                                : route._tag === "RecipeMine"
                                  ? RecipeRunPageLazy(h, {
                                      key: `recipe-mine-${route.params.id}`,
                                      props: { id: route.params.id },
                                      fallback: () => pageFallback(h),
                                    })
                                  : route._tag === "RecipeBuiltin"
                                    ? RecipeRunPageLazy(h, {
                                        key: `recipe-builtin-${route.params.slug}`,
                                        props: { slug: route.params.slug },
                                        fallback: () => pageFallback(h),
                                      })
                                    : route._tag === "RecipeNew"
                                      ? RecipeEditorPageLazy(h, {
                                          key: "recipe-new",
                                          props: {},
                                          fallback: () => pageFallback(h),
                                        })
                                      : route._tag === "RecipeEdit"
                                        ? RecipeEditorPageLazy(h, {
                                            key: `recipe-edit-${route.params.id}`,
                                            props: { id: route.params.id },
                                            fallback: () => pageFallback(h),
                                          })
                                        : route._tag === "RecipeMineEdit"
                                          ? RecipeEditorPageLazy(h, {
                                              key: `recipe-mine-edit-${route.params.id}`,
                                              props: { id: route.params.id },
                                              fallback: () => pageFallback(h),
                                            })
                                          : route._tag === "Dev"
                                            ? devPage(h)
                                            : route._tag === "DevFields"
                                              ? devFieldsPage(h)
                                              : route._tag === "DevJob"
                                                ? devJobPage(h)
                                                : route._tag === "DevStacks"
                                                  ? devStacksPage(h)
                                                  : NotFoundPage(h)

        return drop.root(h.div.class("app-shell")).children(
          Sidebar(h, {
            route,
            favorites: model.favorites,
            history: model.history,
            online: model.pwaOnline,
            updateReady: model.updateReady,
            installAvailable: model.installAvailable,
            openSearch: Message.ToggledPalette(),
            closeMobile: Message.ClosedMobileNav(),
            dismissUpdate: Message.PwaChanged({
              online: model.pwaOnline,
              updateReady: false,
              installAvailable: model.installAvailable,
            }),
          }),
          h.div.class("flex min-h-dvh min-w-0 flex-1 flex-col lg:pl-64").children(
            MobileNav(h, {
              route,
              favorites: model.favorites,
              history: model.history,
              online: model.pwaOnline,
              updateReady: model.updateReady,
              installAvailable: model.installAvailable,
              open: model.mobileNavOpen,
              openSearch: Message.ToggledPalette(),
              closeMobile: Message.ClosedMobileNav(),
              onOpen: Message.OpenedMobileNav(),
              onClose: Message.ClosedMobileNav(),
              dismissUpdate: Message.PwaChanged({
                online: model.pwaOnline,
                updateReady: false,
                installAvailable: model.installAvailable,
              }),
            }),
            h.main.class("site-main").children(page),
            Footer(h),
          ),
          commandPalette(h, model),
          Toast(h, model),
          StackTrayLazy(h, { fallback: () => h.span.class("hidden") }),
        )
      },
    })
  },
})
