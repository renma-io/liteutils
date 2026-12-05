import { ByteSize, Schema } from "effect"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html, HtmlHead, HtmlSubscription } from "effect/ui/html"
import { Button, FileDrop, VirtualGrid } from "effect/ui/kit"
import { CATEGORY_LABELS, TOOL_TIMEOUT_MS } from "@liteutils/domain"
import {
  CATEGORIES,
  getCategory,
  getTool,
  searchTools,
  toolsByCategory,
  type ToolManifest,
} from "@liteutils/tools-catalog"
import { categoryHref, toolHref } from "@liteutils/tools-catalog"
import { subscribeSnapshots } from "@liteutils/ui-bridge"
import { StageFiles } from "./commands/StageFiles.ts"
import { PwaLifecycle } from "./layers/PwaLifecycleActor.ts"
import { AppRoute } from "./routes.ts"

const ToolPageFrameLazy = Component.lazy("ToolPageFrame", () =>
  import("./ToolPageFrame.ts").then((module) => module.ToolPageFrame),
)
const DeskPageLazy = Component.lazy("DeskPage", () =>
  import("./pages/DeskPage.ts").then((module) => module.DeskPage),
)
const StackPageLazy = Component.lazy("StackPage", () =>
  import("./pages/StackPage.ts").then((module) => module.StackPage),
)
const RecipePageLazy = Component.lazy("RecipePage", () =>
  import("./pages/RecipePage.ts").then((module) => module.RecipePage),
)

/**
 * The browser entry calls this before hydrating a prerendered route, so the
 * page module is ready before the router adopts the server's nodes. In-app
 * navigation still uses the lazy fallback while the chunk arrives.
 */
export const preloadRoute = (route: typeof AppRoute.Type): Promise<void> => {
  switch (route._tag) {
    case "Tool":
      return ToolPageFrameLazy.preload()
    case "Desk":
      return DeskPageLazy.preload()
    case "Stacks":
      return StackPageLazy.preload()
    case "Recipes":
      return RecipePageLazy.preload()
    default:
      return Promise.resolve()
  }
}

const pageFallback = (h: Html.H<Message>) =>
  h.div
    .class("page")
    .children(
      h.p.class("eyebrow").children("Loading"),
      h.p.class("muted").children("Opening this page from the local shell."),
    )

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})

const Model = Schema.Struct({
  route: AppRoute,
  paletteOpen: Schema.Boolean,
  paletteQuery: Schema.String,
  pwaOnline: Schema.Boolean,
  updateReady: Schema.Boolean,
  installAvailable: Schema.Boolean,
  staged: Schema.Array(StagedFile),
  toast: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ToggledPalette: {},
  ClosedPalette: {},
  PaletteQueryChanged: { query: Schema.String },
  PwaChanged: {
    online: Schema.Boolean,
    updateReady: Schema.Boolean,
    installAvailable: Schema.Boolean,
  },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(StagedFile) },
  FilesRejected: { reason: Schema.String },
  DismissedToast: {},
})
type Message = typeof Message.Type

const pathOf = (route: typeof AppRoute.Type): string => AppRoute.print(route)

const titleOf = (route: typeof AppRoute.Type): string => {
  switch (route._tag) {
    case "Home":
      return "Liteutils — the local-first desk of 144 small tools"
    case "Category":
      return `${getCategory(route.params.category)?.name ?? "Drawer"} tools — Liteutils`
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.seoTitle ?? "Tool not found — Liteutils"
    }
    case "Desk":
      return "The Desk — local file shelf — Liteutils"
    case "Stacks":
      return "Stacks — batch tools — Liteutils"
    case "Recipes":
      return "Recipes — saved tool chains — Liteutils"
    case "NotFound":
      return "Page not found — Liteutils"
    default:
      return "Liteutils"
  }
}

const descriptionOf = (route: typeof AppRoute.Type): string => {
  switch (route._tag) {
    case "Home":
      return "144 local-first tools across twelve drawers, from PDFs and images to recipes, recipes, and everyday math. Nothing is uploaded."
    case "Category": {
      const category = getCategory(route.params.category)
      return category?.description ?? "Private browser tools by Liteutils."
    }
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.seoDescription ?? "This tool does not exist."
    }
    case "Desk":
      return "A local shelf for files that survives tool switches and reloads. Nothing is uploaded."
    case "Stacks":
      return "Batch many files through one local recipe, with per-file status and a ZIP result."
    case "Recipes":
      return "Save, rerun, and share chains of local tools. Your files never enter the recipe."
    case "NotFound":
      return "The page you requested does not exist."
    default:
      return "Private browser tools by Liteutils."
  }
}

const navItems = CATEGORIES.slice(0, 6)

const Header = (h: Html.H<Message>, model: Model) => {
  const nav = h.nav
    .class("top-nav")
    .attr("aria-label", "Tool categories")
    .children(
      ...navItems.map((category) =>
        h.a
          .key(category.id)
          .class("nav-link")
          .attr("href", categoryHref(category.id))
          .children(category.name),
      ),
      h.a.class("nav-link all-drawers").attr("href", "/#drawers").children("All drawers"),
    )

  const utilityNav = h.nav
    .class("utility-nav")
    .attr("aria-label", "Workspace")
    .children(
      h.a.class("utility-link").attr("href", "/desk").children("Desk"),
      h.a.class("utility-link").attr("href", "/stacks").children("Stacks"),
      h.a.class("utility-link").attr("href", "/recipes").children("Recipes"),
    )

  return h.header.class("site-header").children(
    h.div.class("brand-row").children(
      h.a
        .class("brand")
        .attr("href", "/")
        .children(h.span.class("brand-mark").children("L"), h.span.children("Liteutils")),
      nav,
      utilityNav,
      h.div.class("header-actions").children(
        h.button
          .class("search-trigger")
          .attr("type", "button")
          .attr("aria-label", "Search tools ⌘K")
          .on("click", Message.ToggledPalette())
          .children(
            h.span.children("Search tools"),
            h.kbd.attr("aria-hidden", "true").children("⌘K"),
          ),
        ...(model.installAvailable
          ? [
              h.button
                .class("status-pill pwa-action is-install")
                .attr("type", "button")
                .attr("data-install-app", "")
                .attr("aria-label", "Install app")
                .attr("title", "Install Liteutils for offline use. Files stay on this device.")
                .children(h.span.class("status-dot is-online"), h.span.children("Install app")),
            ]
          : []),
        model.updateReady
          ? h.button
              .class("status-pill pwa-action is-update")
              .attr("type", "button")
              .attr("data-update-app", "")
              .attr("aria-label", "Update available. Reload to apply the update.")
              .attr("title", "Reload to apply the update. Desk files stay on this device.")
              .children(
                h.span.class("status-dot is-online"),
                h.span.children("Update available · reload"),
              )
          : h.div
              .class("status-pill")
              .attr("title", "Every file stays in this tab.")
              .children(
                h.span.class(`status-dot ${model.pwaOnline ? "is-online" : "is-offline"}`),
                h.span.children(
                  model.pwaOnline ? "Offline-ready · 0 bytes uploaded" : "Offline · local only",
                ),
              ),
        ...(model.updateReady
          ? [
              h.button
                .class("status-pill pwa-action is-dismiss")
                .attr("type", "button")
                .attr("data-dismiss-update", "")
                .attr("aria-label", "Dismiss update notification")
                .children("Dismiss"),
            ]
          : []),
      ),
    ),
  )
}

const ToolCard = (h: Html.H<Message>, tool: ToolManifest) =>
  h.a
    .key(tool.slug)
    .class("tool-card")
    .attr("href", toolHref(tool.slug))
    .children(
      h.div
        .class("tool-card-head")
        .children(
          h.span.class(`tool-glyph accent-${tool.primaryCategory}`).children(tool.name.slice(0, 1)),
          h.span.class("tool-engine").children(tool.engineId),
        ),
      h.h3.children(tool.name),
      h.p.children(tool.description),
      h.div
        .class("tool-card-foot")
        .children(
          h.span.children(CATEGORY_LABELS[tool.primaryCategory]),
          h.span.children(tool.featured ? "Featured" : "Open"),
        ),
    )

const ToolGrid = (h: Html.H<Message>, tools: ReadonlyArray<ToolManifest>) => {
  const columns = 3
  const rows = Math.max(1, Math.ceil(tools.length / columns))
  return VirtualGrid(h, {
    props: {
      rows: { count: rows, size: 214, initialCount: 4 },
      columns: { count: columns, size: 360, initialCount: 3 },
    },
    view: (grid) =>
      grid.viewport(h.div.class("tool-grid-viewport")).children(
        grid.grid(h.div).children(
          grid.body(h.div).children(
            grid.rows.map((row) =>
              grid.row({ element: h.div.key(`row-${row}`), index: row }).children(
                grid.columns.map((column) => {
                  const tool = tools[row * columns + column]
                  return grid
                    .cell({
                      element: h.div.key(tool?.slug ?? `empty-${row}-${column}`),
                      index: column,
                    })
                    .children(
                      tool === undefined ? h.div.class("tool-card is-empty") : ToolCard(h, tool),
                    )
                }),
              ),
            ),
          ),
        ),
      ),
  })
}

const HomeDirectory = (h: Html.H<Message>) =>
  h.div.class("page home-page").children(
    h.section.class("hero").children(
      h.div.class("eyebrow").children("A local-first desk · twelve drawers · no uploads"),
      h.h1.children(
        "Put it on the desk. ",
        h.span.class("hero-accent").children("Keep it to yourself."),
      ),
      h.p
        .class("hero-copy")
        .children(
          "A warm little workbench for the small jobs: merge a PDF, trim a clip, settle a recipe, check a hash. Every byte stays on your device, and the drawers open offline.",
        ),
      h.div
        .class("hero-actions")
        .children(
          h.a.class("primary-button").attr("href", "#drawers").children("Open a drawer"),
          h.button
            .class("secondary-button")
            .attr("type", "button")
            .on("click", Message.ToggledPalette())
            .children("Search all 144 tools"),
        ),
      h.dl
        .class("hero-stats")
        .children(
          h.div.children(h.dt.children("144"), h.dd.children("tools on the desk")),
          h.div.children(h.dt.children("12"), h.dd.children("drawers")),
          h.div.children(h.dt.children("0"), h.dd.children("bytes uploaded")),
          h.div.children(h.dt.children("158"), h.dd.children("pages that work offline")),
        ),
      h.details
        .class("privacy-stamp hero-stamp")
        .attr("data-testid", "requests-stamp")
        .children(
          h.summary
            .attr("aria-label", "LOCAL · 0 REQUESTS · OFFLINE READY")
            .children(h.span.children("LOCAL · 0 REQUESTS · OFFLINE READY")),
          h.p
            .class("stamp-detail")
            .children(
              "connect-src 'none'. No uploads, no analytics, no third-party fonts. Every tool chunk and recipe runs in this tab, and the shell can be served from the offline cache.",
            ),
        ),
    ),
    h.section
      .class("drawer-grid")
      .id("drawers")
      .attr("aria-label", "The twelve drawers")
      .children(
        h.div
          .class("section-heading")
          .children(
            h.div.children(
              h.p.class("eyebrow").children("The drawers"),
              h.h2.children("Twelve places to start"),
            ),
            h.p.children("Pick a drawer. Every card opens a working tool, not a promise."),
          ),
        h.div.class("drawer-list").children(
          ...CATEGORIES.map((category) =>
            h.a
              .key(category.id)
              .class("drawer-card")
              .attr("href", categoryHref(category.id))
              .style({ "--drawer-accent": category.accent })
              .children(
                h.span.class("drawer-tab").children(category.name),
                h.p.class("drawer-tagline").children(category.tagline),
                h.p.class("drawer-copy").children(category.description),
                h.span
                  .class("drawer-count")
                  .children(`${toolsByCategory(category.id).length} tools →`),
              ),
          ),
        ),
      ),
    h.section
      .class("directory")
      .id("tool-directory")
      .children(
        h.div
          .class("section-heading")
          .children(
            h.div.children(
              h.p.class("eyebrow").children("The directory"),
              h.h2.children("Recently sharpened"),
            ),
            h.p.children(
              "Every tool has a real implementation, an example you can run, and a question someone actually asked.",
            ),
          ),
        ToolGrid(h, searchTools("", 12)),
      ),
    h.section.class("proof-strip").children(
      h.div.children(
        h.p.class("eyebrow").children("The proof"),
        h.h2.children("Nothing leaves this tab."),
      ),
      h.div
        .class("proof-notes")
        .children(
          h.p.children(
            "Tool pages ship with a local-only network rule. The result appears in the same tab, because there is no upload endpoint to call.",
          ),
          h.p.children(
            "Install the desk once and the shell, drawers, and used tools keep working on a plane, a train, or a bad hotel Wi-Fi.",
          ),
        ),
      h.details
        .class("privacy-stamp")
        .attr("data-testid", "proof-requests-stamp")
        .children(
          h.summary
            .attr("aria-label", "LOCAL · 0 REQUESTS · OFFLINE READY")
            .children(h.span.children("LOCAL · 0 REQUESTS · OFFLINE READY")),
          h.p
            .class("stamp-detail")
            .children(
              "connect-src 'none'. No uploads, no analytics, no third-party fonts. The page proves it by staying inside this tab, even with the network switched off.",
            ),
        ),
    ),
  )

const CategoryPage = (
  h: Html.H<Message>,
  categoryId: (typeof AppRoute.Type & { _tag: "Category" })["params"]["category"],
) => {
  const category = getCategory(categoryId)
  const tools = toolsByCategory(categoryId)

  return h.div.class("page category-page").children(
    h.nav
      .class("breadcrumbs")
      .attr("aria-label", "Breadcrumb")
      .children(
        h.a.attr("href", "/").children("Home"),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.span.children(category?.name ?? "Drawer"),
      ),
    h.header
      .class("page-hero drawer-hero")
      .style(category === undefined ? {} : { "--drawer-accent": category.accent })
      .children(
        h.p.class("eyebrow").children("Drawer"),
        h.h1.children(category?.name ?? "Tools"),
        h.p.class("drawer-tagline").children(category?.tagline ?? ""),
        h.p.children(category?.description ?? ""),
        h.p.class("category-count").children(`${tools.length} tools · every one runs in this tab`),
      ),
    h.section.class("directory").children(ToolGrid(h, tools)),
  )
}

const ToolPage = (
  h: Html.H<Message>,
  slug: string,
  staged: ReadonlyArray<typeof StagedFile.Type>,
) => {
  const tool = getTool(slug)
  if (tool === undefined) return NotFoundPage(h)

  return h.div.class("page tool-page").children(
    h.nav
      .class("breadcrumbs")
      .attr("aria-label", "Breadcrumb")
      .children(
        h.a.attr("href", "/").children("Home"),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.a
          .attr("href", categoryHref(tool.primaryCategory))
          .children(CATEGORY_LABELS[tool.primaryCategory]),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.span.children(tool.name),
      ),
    h.header
      .class("tool-hero")
      .children(
        h.div
          .class("tool-title-block")
          .children(
            h.div
              .class("tool-badges")
              .children(
                h.span.class("badge").children(CATEGORY_LABELS[tool.primaryCategory]),
                h.span.class("badge").children(tool.engineId),
                h.span
                  .class("badge")
                  .children(
                    tool.capabilities.includes("network-opt-in")
                      ? "network opt-in"
                      : "runs locally",
                  ),
              ),
            h.h1.children(tool.name),
            h.p.class("tool-lede").children(tool.description),
            h.p.class("example-line").children(tool.example),
          ),
        h.details
          .class("privacy-stamp tool-stamp")
          .children(
            h.summary
              .attr("aria-label", "LOCAL · 0 REQUESTS · OFFLINE READY")
              .children(h.span.children("LOCAL · 0 REQUESTS · OFFLINE READY")),
            h.p
              .class("stamp-detail")
              .children(
                "connect-src 'none'. No analytics, no fonts, no upload endpoint. The page and its tool chunk can be served from the offline cache.",
              ),
          ),
      ),
    ToolPageFrameLazy(h, {
      key: tool.slug,
      props: {
        slug: tool.slug,
        engineId: tool.engineId,
        archetype: tool.archetype,
        inputMode: tool.inputMode,
        timeoutMs: TOOL_TIMEOUT_MS,
        staged,
      },
      fallback: () => pageFallback(h),
    }),
    h.section
      .class("faq-block")
      .children(
        h.h2.children("A question people ask"),
        h.details
          .class("faq-item")
          .children(h.summary.children(tool.faq.question), h.p.children(tool.faq.answer)),
      ),
    h.section
      .class("tool-notes")
      .children(
        h.h2.children("Why this stays private"),
        h.p.children(
          "The browser loads the tool chunk once, then every operation runs in this tab. There is no upload endpoint to misconfigure, and the page ships with a local-only network rule.",
        ),
        h.p
          .class("muted")
          .children(
            "Files are read from your disk into memory. Results are handed back as downloads. Nothing is sent to a server, and nothing is stored unless you put it on the Desk.",
          ),
      ),
  )
}

const NotFoundPage = (h: Html.H<Message>) =>
  h.div
    .class("page not-found")
    .children(
      h.p.class("eyebrow").children("404"),
      h.h1.children("This page is not in the catalog."),
      h.p.children("Try the directory or press ⌘K to search."),
      h.a.class("primary-button").attr("href", "/").children("Back to all tools"),
    )

const CommandPalette = (h: Html.H<Message>, model: Model) => {
  // The closed dialog is hidden, so do not hydrate a result list nobody can
  // see. Opening the palette renders the current query's matches.
  const results = model.paletteOpen ? searchTools(model.paletteQuery, 14) : []
  return h.dialog
    .class("command-palette")
    .modal(model.paletteOpen)
    .on("cancel", Message.ClosedPalette())
    .children(
      h.div.class("palette-inner").children(
        h.div.class("palette-search").children(
          h.span.class("palette-icon").children("⌘"),
          h.input
            .class("palette-input")
            .attr("type", "search")
            .attr("aria-label", "Search tools")
            .attr("placeholder", "Search PDF, image, JSON, hash…")
            .attr("autofocus", "")
            .value(model.paletteQuery)
            .on("input", ({ value }) => Message.PaletteQueryChanged({ query: value })),
          h.button
            .class("palette-close")
            .attr("type", "button")
            .attr("aria-label", "Close search")
            .on("click", Message.ClosedPalette())
            .children("Esc"),
        ),
        h.ul
          .class("palette-results")
          .children(
            ...results.map((tool) =>
              h.li
                .key(tool.slug)
                .children(
                  h.a
                    .class("palette-result")
                    .attr("href", toolHref(tool.slug))
                    .on("click", Message.ClosedPalette())
                    .children(
                      h.span.class("result-name").children(tool.name),
                      h.span
                        .class("result-category")
                        .children(CATEGORY_LABELS[tool.primaryCategory]),
                      h.span.class("result-description").children(tool.description),
                    ),
                ),
            ),
          ),
        results.length === 0
          ? h.p.class("palette-empty").children("No tool matches that search yet.")
          : h.p
              .class("palette-hint")
              .children("Enter opens · Esc closes · results come from the eager metadata index"),
      ),
    )
}

const Toast = (h: Html.H<Message>, model: Model) =>
  model.toast === null
    ? h.span.class("toast-slot")
    : h.div
        .class("toast")
        .attr("role", "status")
        .children(
          h.span.children(model.toast),
          Button(h, { onPress: Message.DismissedToast() }).class("toast-close").children("Dismiss"),
        )

const Footer = (h: Html.H<Message>) =>
  h.footer
    .class("site-footer")
    .children(
      h.p.children("Liteutils · tools that stay on your device."),
      h.p
        .class("muted")
        .children("Effect v4 · effect/ui · @xstate/effect · static HTML · Workbox offline shell"),
    )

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
    pwaOnline: true,
    updateReady: false,
    installAvailable: false,
    staged: [],
    toast: null,
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "ChangedRoute":
        return { ...model, route: message.route }
      case "ToggledPalette":
        return {
          ...model,
          paletteOpen: !model.paletteOpen,
          paletteQuery: model.paletteOpen ? model.paletteQuery : "",
        }
      case "ClosedPalette":
        return { ...model, paletteOpen: false, paletteQuery: "" }
      case "PaletteQueryChanged":
        return { ...model, paletteQuery: message.query }
      case "PwaChanged":
        return {
          ...model,
          pwaOnline: message.online,
          updateReady: message.updateReady,
          installAvailable: message.installAvailable,
        }
      case "FilesPicked":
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
      case "FilesStaged":
        return {
          ...model,
          staged: [...model.staged, ...message.files],
          toast: `${message.files.length} file${message.files.length === 1 ? "" : "s"} staged locally. Nothing was uploaded.`,
        }
      case "FilesRejected":
        return { ...model, toast: message.reason }
      case "DismissedToast":
        return { ...model, toast: null }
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
      href: `https://liteutils.site${pathOf($.model.route)}`,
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
    const page =
      route._tag === "Home"
        ? HomeDirectory(h)
        : route._tag === "Category"
          ? CategoryPage(h, route.params.category)
          : route._tag === "Tool"
            ? ToolPage(h, route.params.slug, model.staged)
            : route._tag === "Desk"
              ? DeskPageLazy(h, { fallback: () => pageFallback(h) })
              : route._tag === "Stacks"
                ? StackPageLazy(h, { fallback: () => pageFallback(h) })
                : route._tag === "Recipes"
                  ? RecipePageLazy(h, { fallback: () => pageFallback(h) })
                  : NotFoundPage(h)

    return FileDrop(h, {
      props: {
        multiple: true,
        maxSize: ByteSize.mebibytes(512),
      },
      onEmit: {
        Picked: ({ files }) => Message.FilesPicked({ files }),
        Rejected: ({ reason }) => Message.FilesRejected({ reason }),
      },
      view: (drop) =>
        drop
          .root(h.div.class("app-shell"))
          .children(
            Header(h, model),
            h.main.class("site-main").children(page),
            CommandPalette(h, model),
            Toast(h, model),
            Footer(h),
            h.div
              .class("sr-only")
              .children(drop.trigger(h.button).attr("type", "button").children("Choose files")),
          ),
    })
  },
})
