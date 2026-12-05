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
      h.p
        .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
        .children("Loading"),
      h.p.class("m-0 text-sm text-ink-3").children("Opening this page from the local shell."),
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
    .class(
      "order-3 flex w-full items-center gap-1 overflow-x-auto md:order-none md:w-auto md:flex-1",
    )
    .attr("aria-label", "Tool categories")
    .children(
      ...navItems.map((category) =>
        h.a
          .key(category.id)
          .class(
            "shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-2 no-underline transition-colors hover:bg-surface hover:text-ink",
          )
          .attr("href", categoryHref(category.id))
          .children(category.name),
      ),
      h.a
        .class(
          "shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent no-underline transition-colors hover:bg-accent-soft",
        )
        .attr("href", "/#drawers")
        .children("All drawers"),
    )

  const utilityNav = h.nav
    .class("hidden items-center gap-0.5 rounded-lg border border-hairline bg-card p-0.5 sm:flex")
    .attr("aria-label", "Workspace")
    .children(
      h.a
        .class(
          "rounded-md px-2 py-1 text-xs font-medium text-ink-3 no-underline transition-colors hover:bg-surface hover:text-ink",
        )
        .attr("href", "/desk")
        .children("Desk"),
      h.a
        .class(
          "rounded-md px-2 py-1 text-xs font-medium text-ink-3 no-underline transition-colors hover:bg-surface hover:text-ink",
        )
        .attr("href", "/stacks")
        .children("Stacks"),
      h.a
        .class(
          "rounded-md px-2 py-1 text-xs font-medium text-ink-3 no-underline transition-colors hover:bg-surface hover:text-ink",
        )
        .attr("href", "/recipes")
        .children("Recipes"),
    )

  const statusPill = (online: boolean, label: string) =>
    h.div
      .class(
        "hidden h-8 items-center gap-2 rounded-lg border border-hairline bg-card px-2.5 text-xs text-ink-3 lg:inline-flex",
      )
      .attr("title", "Every file stays in this tab.")
      .children(
        h.span
          .class("size-1.5 rounded-full")
          .class(online ? "bg-ok" : "bg-warn"),
        h.span.children(label),
      )

  return h.header
    .class("sticky top-0 z-40 border-b border-hairline bg-canvas/85 backdrop-blur-md")
    .children(
      h.div
        .class("mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6")
        .children(
          h.a
            .class("inline-flex shrink-0 items-center gap-2 text-ink no-underline")
            .attr("href", "/")
            .children(
              h.span
                .class(
                  "grid size-8 place-items-center rounded-lg bg-brand text-sm font-semibold text-white",
                )
                .children("L"),
              h.span.class("text-[17px] font-semibold tracking-tight").children("Liteutils"),
            ),
          nav,
          utilityNav,
          h.div.class("ml-auto flex items-center gap-2").children(
            h.button
              .class(
                "inline-flex h-8 items-center gap-2 rounded-lg border border-hairline bg-card px-2.5 text-sm text-ink-3 transition-colors hover:bg-surface hover:text-ink",
              )
              .attr("type", "button")
              .attr("aria-label", "Search tools ⌘K")
              .on("click", Message.ToggledPalette())
              .children(
                h.span.class("hidden sm:inline").children("Search"),
                h.kbd
                  .class(
                    "rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px]",
                  )
                  .attr("aria-hidden", "true")
                  .children("⌘K"),
              ),
            ...(model.installAvailable
              ? [
                  h.button
                    .class(
                      "inline-flex h-8 items-center gap-2 rounded-lg border border-hairline bg-card px-2.5 text-xs text-ink-2 transition-colors hover:bg-surface",
                    )
                    .attr("type", "button")
                    .attr("data-install-app", "")
                    .attr("aria-label", "Install app")
                    .attr(
                      "title",
                      "Install Liteutils for offline use. Files stay on this device.",
                    )
                    .children(
                      h.span.class("size-1.5 rounded-full bg-ok"),
                      h.span.children("Install app"),
                    ),
                ]
              : []),
            model.updateReady
              ? h.button
                  .class(
                    "inline-flex h-8 items-center gap-2 rounded-lg border border-hairline bg-card px-2.5 text-xs text-ink-2 transition-colors hover:bg-surface",
                  )
                  .attr("type", "button")
                  .attr("data-update-app", "")
                  .attr("aria-label", "Update available. Reload to apply the update.")
                  .attr("title", "Reload to apply the update. Desk files stay on this device.")
                  .children(
                    h.span.class("size-1.5 rounded-full bg-ok"),
                    h.span.children("Update available · reload"),
                  )
              : statusPill(
                  model.pwaOnline,
                  model.pwaOnline ? "Offline-ready · 0 bytes uploaded" : "Offline · local only",
                ),
            ...(model.updateReady
              ? [
                  h.button
                    .class(
                      "inline-flex h-8 items-center rounded-lg border border-hairline bg-card px-2.5 text-xs text-ink-3 transition-colors hover:bg-surface hover:text-ink",
                    )
                    .attr("type", "button")
                    .attr("data-dismiss-update", "")
                    .attr("aria-label", "Dismiss update notification")
                    .children("Dismiss"),
                ]
              : []),
            h.button
              .class(
                "grid size-8 place-items-center rounded-lg border border-hairline bg-card text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink",
              )
              .attr("type", "button")
              .attr("data-theme-toggle", "")
              .attr("aria-label", "Switch theme")
              .children(
                h.span.class("dark:hidden").children("☀"),
                h.span.class("hidden dark:inline").children("☾"),
              ),
          ),
        ),
    )
}

const ToolCard = (h: Html.H<Message>, tool: ToolManifest) => {
  const accent = getCategory(tool.primaryCategory)?.accent
  return h.a
    .key(tool.slug)
    .class(
      "tool-card flex min-h-[196px] flex-col rounded-[var(--radius-card)] border border-hairline bg-card p-4 text-ink no-underline shadow-card transition duration-150 hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0",
    )
    .attr("href", toolHref(tool.slug))
    .children(
      h.div
        .class("tool-card-head mb-3 flex items-center justify-between")
        .children(
          h.span
            .class(
              "tool-glyph grid size-9 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card-2 text-base font-semibold",
            )
            .style(accent === undefined ? {} : { color: accent })
            .children(tool.name.slice(0, 1)),
          h.span
            .class("tool-engine font-mono text-[10px] uppercase tracking-[0.06em] text-ink-3")
            .children(tool.engineId),
        ),
      h.h3.class("mb-1.5 text-base font-semibold tracking-tight text-ink").children(tool.name),
      h.p.class("m-0 text-sm leading-relaxed text-ink-2").children(tool.description),
      h.div
        .class(
          "tool-card-foot mt-auto flex justify-between gap-2 pt-4 font-mono text-[10px] uppercase tracking-[0.04em] text-ink-3",
        )
        .children(
          h.span.children(CATEGORY_LABELS[tool.primaryCategory]),
          h.span.children(tool.featured ? "Featured" : "Open"),
        ),
    )
}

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
                      tool === undefined
                        ? h.div.class(
                            "tool-card is-empty flex min-h-[196px] flex-col rounded-[var(--radius-card)] border border-dashed border-hairline bg-transparent",
                          )
                        : ToolCard(h, tool),
                    )
                }),
              ),
            ),
          ),
        ),
      ),
  })
}

const PrivacyStamp = (
  h: Html.H<Message>,
  options: { detail: string; className?: string },
) =>
  h.details
    .class(
      `privacy-stamp flex max-w-full flex-col rounded-[var(--radius-field)] border border-hairline bg-card p-1 ${options.className ?? ""}`,
    )
    .children(
      h.summary
        .class(
          "flex cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-ink-3 [&::-webkit-details-marker]:hidden",
        )
        .attr("aria-label", "LOCAL · 0 REQUESTS · OFFLINE READY")
        .children(h.span.children("LOCAL · 0 REQUESTS · OFFLINE READY")),
      h.p
        .class(
          `stamp-detail mt-1 max-w-sm border-t border-dashed border-hairline px-2 pb-1 pt-2 text-xs leading-relaxed text-ink-3`,
        )
        .children(options.detail),
    )

const HomeDirectory = (h: Html.H<Message>) =>
  h.div.class("page home-page").children(
    h.section
      .class(
        "hero grid max-w-[900px] gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:py-20",
      )
      .children(
        h.div.class("flex flex-col gap-4").children(
          h.p
            .class(
              "eyebrow m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
            )
            .children("A local-first desk · twelve drawers · no uploads"),
          h.h1
            .class(
              "max-w-[16ch] text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl",
            )
            .children(
              "Put it on the desk. ",
              h.span
                .class("hero-accent text-brand underline decoration-2 underline-offset-4")
                .children("Keep it to yourself."),
            ),
          h.p
            .class("max-w-[62ch] text-base leading-relaxed text-ink-2 sm:text-lg")
            .children(
              "A warm little workbench for the small jobs: merge a PDF, trim a clip, settle a recipe, check a hash. Every byte stays on your device, and the drawers open offline.",
            ),
          h.div
            .class("flex flex-wrap gap-2.5 pt-1")
            .children(
              h.a
                .class(
                  "primary-button inline-flex min-h-11 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-4 text-sm font-semibold text-white no-underline shadow-none transition-colors hover:translate-y-0 hover:bg-accent-2 hover:shadow-none",
                )
                .attr("href", "#drawers")
                .children("Open a drawer"),
              h.button
                .class(
                  "secondary-button inline-flex min-h-11 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-4 text-sm font-semibold text-ink shadow-none transition-colors hover:translate-y-0 hover:border-hairline-2 hover:bg-surface",
                )
                .attr("type", "button")
                .on("click", Message.ToggledPalette())
                .children("Search all 144 tools"),
            ),
          h.dl
            .class("mt-4 flex flex-wrap gap-x-8 gap-y-4 border-t border-hairline pt-5")
            .children(
              h.div.class("flex flex-col-reverse gap-0.5").children(
                h.dt.class("text-2xl font-semibold leading-none tracking-tight text-ink").children("144"),
                h.dd.class("m-0 text-xs text-ink-3").children("tools on the desk"),
              ),
              h.div.class("flex flex-col-reverse gap-0.5").children(
                h.dt.class("text-2xl font-semibold leading-none tracking-tight text-ink").children("12"),
                h.dd.class("m-0 text-xs text-ink-3").children("drawers"),
              ),
              h.div.class("flex flex-col-reverse gap-0.5").children(
                h.dt.class("text-2xl font-semibold leading-none tracking-tight text-ink").children("0"),
                h.dd.class("m-0 text-xs text-ink-3").children("bytes uploaded"),
              ),
              h.div.class("flex flex-col-reverse gap-0.5").children(
                h.dt.class("text-2xl font-semibold leading-none tracking-tight text-ink").children("158"),
                h.dd.class("m-0 text-xs text-ink-3").children("pages that work offline"),
              ),
            ),
        ),
        PrivacyStamp(h, {
          detail:
            "connect-src 'none'. No uploads, no analytics, no third-party fonts. Every tool chunk and recipe runs in this tab, and the shell can be served from the offline cache.",
        }).attr("data-testid", "requests-stamp"),
      ),
    h.section
      .class("drawer-grid py-10 sm:py-14")
      .id("drawers")
      .attr("aria-label", "The twelve drawers")
      .children(
        h.div
          .class(
            "section-heading mb-6 flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between",
          )
          .children(
            h.div.children(
              h.p
                .class(
                  "eyebrow m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
                )
                .children("The drawers"),
              h.h2
                .class("text-2xl font-semibold tracking-tight text-ink sm:text-3xl")
                .children("Twelve places to start"),
            ),
            h.p
              .class("max-w-[42ch] text-sm text-ink-2 sm:text-right")
              .children("Pick a drawer. Every card opens a working tool, not a promise."),
          ),
        h.div
          .class(
            "drawer-list grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
          )
          .children(
            ...CATEGORIES.map((category) =>
              h.a
                .key(category.id)
                .class(
                  "drawer-card group relative flex min-h-[190px] flex-col rounded-[var(--radius-card)] border border-hairline bg-card p-5 text-ink no-underline shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-hairline-2 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                )
                .attr("href", categoryHref(category.id))
                .style({ "--drawer-accent": category.accent })
                .children(
                  h.span
                    .class("drawer-tab text-lg font-semibold tracking-tight")
                    .children(category.name),
                  h.p
                    .class(
                      "drawer-tagline mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--drawer-accent)]",
                    )
                    .children(category.tagline),
                  h.p
                    .class("drawer-copy mt-2 text-sm leading-relaxed text-ink-2")
                    .children(category.description),
                  h.span
                    .class("drawer-count mt-auto pt-4 font-mono text-xs text-ink-3")
                    .children(`${toolsByCategory(category.id).length} tools →`),
                ),
            ),
          ),
      ),
    h.section
      .class("py-10 sm:py-14")
      .id("tool-directory")
      .children(
        h.div
          .class(
            "section-heading mb-6 flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between",
          )
          .children(
            h.div.children(
              h.p
                .class(
                  "eyebrow m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
                )
                .children("The directory"),
              h.h2
                .class("text-2xl font-semibold tracking-tight text-ink sm:text-3xl")
                .children("Recently sharpened"),
            ),
            h.p
              .class("max-w-[42ch] text-sm text-ink-2 sm:text-right")
              .children(
                "Every tool has a real implementation, an example you can run, and a question someone actually asked.",
              ),
          ),
        ToolGrid(h, searchTools("", 12)),
      ),
    h.section
      .class(
        "proof-strip mt-8 grid gap-6 rounded-[var(--radius-card)] border border-hairline bg-card p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center",
      )
      .children(
        h.div.children(
          h.p
            .class(
              "eyebrow m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
            )
            .children("The proof"),
          h.h2
            .class("text-2xl font-semibold tracking-tight text-ink")
            .children("Nothing leaves this tab."),
        ),
        h.div.class("proof-notes flex flex-col gap-2").children(
          h.p
            .class("m-0 text-sm leading-relaxed text-ink-2")
            .children(
              "Tool pages ship with a local-only network rule. The result appears in the same tab, because there is no upload endpoint to call.",
            ),
          h.p
            .class("m-0 text-sm leading-relaxed text-ink-2")
            .children(
              "Install the desk once and the shell, drawers, and used tools keep working on a plane, a train, or a bad hotel Wi-Fi.",
            ),
        ),
        PrivacyStamp(h, {
          detail:
            "connect-src 'none'. No uploads, no analytics, no third-party fonts. The page proves it by staying inside this tab, even with the network switched off.",
        }).attr("data-testid", "proof-requests-stamp"),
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
      .class("mb-5 flex flex-wrap gap-1 text-sm text-ink-3")
      .attr("aria-label", "Breadcrumb")
      .children(
        h.a
          .class("text-ink-3 no-underline hover:text-ink hover:underline")
          .attr("href", "/")
          .children("Home"),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.span.children(category?.name ?? "Drawer"),
      ),
    h.header
      .class("flex flex-col gap-2 border-b border-hairline pb-8")
      .style(category === undefined ? {} : { "--drawer-accent": category.accent })
      .children(
        h.p
          .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
          .children("Drawer"),
        h.h1
          .class("text-4xl font-semibold tracking-tight text-ink sm:text-5xl")
          .children(category?.name ?? "Tools"),
        h.p
          .class("m-0 font-mono text-xs uppercase tracking-[0.04em]")
          .style(category === undefined ? {} : { color: category.accent })
          .children(category?.tagline ?? ""),
        h.p.class("max-w-[70ch] text-base leading-relaxed text-ink-2").children(
          category?.description ?? "",
        ),
        h.p
          .class("m-0 mt-2 font-mono text-xs text-ink-3")
          .children(`${tools.length} tools · every one runs in this tab`),
      ),
    h.section.class("py-8").children(ToolGrid(h, tools)),
  )
}

const ToolPage = (
  h: Html.H<Message>,
  slug: string,
  staged: ReadonlyArray<typeof StagedFile.Type>,
) => {
  const tool = getTool(slug)
  if (tool === undefined) return NotFoundPage(h)

  return h.div.class("page tool-page pt-6").children(
    h.nav
      .class("mb-5 flex flex-wrap gap-1 text-sm text-ink-3")
      .attr("aria-label", "Breadcrumb")
      .children(
        h.a
          .class("text-ink-3 no-underline hover:text-ink hover:underline")
          .attr("href", "/")
          .children("Home"),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.a
          .class("text-ink-3 no-underline hover:text-ink hover:underline")
          .attr("href", categoryHref(tool.primaryCategory))
          .children(CATEGORY_LABELS[tool.primaryCategory]),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.span.children(tool.name),
      ),
    h.header
      .class(
        "tool-hero flex flex-col justify-between gap-6 border-b border-hairline pb-6 sm:flex-row sm:items-start",
      )
      .children(
        h.div
          .class("tool-title-block max-w-[800px]")
          .children(
            h.div
              .class("tool-badges mb-3 flex flex-wrap gap-1.5")
              .children(
                h.span
                  .class(
                    "badge rounded-md border border-hairline bg-card-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3",
                  )
                  .children(CATEGORY_LABELS[tool.primaryCategory]),
                h.span
                  .class(
                    "badge rounded-md border border-hairline bg-card-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3",
                  )
                  .children(tool.engineId),
                h.span
                  .class(
                    "badge rounded-md border border-hairline bg-card-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3",
                  )
                  .children(
                    tool.capabilities.includes("network-opt-in")
                      ? "network opt-in"
                      : "runs locally",
                  ),
              ),
            h.h1
              .class("text-3xl font-semibold tracking-tight text-ink sm:text-5xl")
              .children(tool.name),
            h.p
              .class("mt-3 max-w-[64ch] text-base leading-relaxed text-ink-2 sm:text-lg")
              .children(tool.description),
            h.p
              .class(
                "example-line mt-3 rounded-[var(--radius-field)] border-l-[3px] border-warn/60 bg-warn/5 px-3 py-1.5 font-mono text-xs text-ink-3",
              )
              .children(tool.example),
          ),
        PrivacyStamp(h, {
          detail:
            "connect-src 'none'. No analytics, no fonts, no upload endpoint. The page and its tool chunk can be served from the offline cache.",
          className: "tool-stamp shrink-0",
        }),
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
      .class("mt-6 border-t border-hairline pt-4")
      .children(
        h.h2.class("mb-3 text-xl font-semibold tracking-tight text-ink").children("A question people ask"),
        h.details
          .class("faq-item rounded-[var(--radius-field)] border border-hairline bg-card")
          .children(
            h.summary
              .class("min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-ink")
              .children(tool.faq.question),
            h.p.class("m-0 px-4 pb-4 text-sm leading-relaxed text-ink-2").children(tool.faq.answer),
          ),
      ),
    h.section
      .class("mt-6 border-t border-hairline pt-4")
      .children(
        h.h2.class("mb-3 text-xl font-semibold tracking-tight text-ink").children("Why this stays private"),
        h.p.class("max-w-[80ch] text-sm leading-relaxed text-ink-2").children(
          "The browser loads the tool chunk once, then every operation runs in this tab. There is no upload endpoint to misconfigure, and the page ships with a local-only network rule.",
        ),
        h.p
          .class("max-w-[80ch] text-sm leading-relaxed text-ink-3")
          .children(
            "Files are read from your disk into memory. Results are handed back as downloads. Nothing is sent to a server, and nothing is stored unless you put it on the Desk.",
          ),
      ),
  )
}

const NotFoundPage = (h: Html.H<Message>) =>
  h.div
    .class("page not-found grid min-h-[55vh] place-content-center gap-4 text-center")
    .children(
      h.p
        .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
        .children("404"),
      h.h1
        .class("text-3xl font-semibold tracking-tight text-ink sm:text-5xl")
        .children("This page is not in the catalog."),
      h.p.class("m-0 text-base text-ink-2").children("Try the directory or press ⌘K to search."),
      h.a
        .class(
          "primary-button justify-self-center inline-flex min-h-11 items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white no-underline transition-colors hover:bg-accent-2",
        )
        .attr("href", "/")
        .children("Back to all tools"),
    )

const CommandPalette = (h: Html.H<Message>, model: Model) => {
  // The closed dialog is hidden, so do not hydrate a result list nobody can
  // see. Opening the palette renders the current query's matches.
  const results = model.paletteOpen ? searchTools(model.paletteQuery, 14) : []
  return h.dialog
    .class(
      "command-palette m-auto w-[min(680px,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-hairline-2 bg-canvas p-0 text-ink shadow-pop backdrop:bg-ink/35 backdrop:backdrop-blur-sm",
    )
    .modal(model.paletteOpen)
    .on("cancel", Message.ClosedPalette())
    .children(
      h.div.class("p-2.5").children(
        h.div
          .class("flex items-center gap-2 border-b border-hairline p-1")
          .children(
            h.span.class("font-mono text-ink-3").children("⌘"),
            h.input
              .class(
                "min-h-11 flex-1 border-0 bg-transparent text-base font-medium text-ink outline-none placeholder:text-ink-4",
              )
              .attr("type", "search")
              .attr("aria-label", "Search tools")
              .attr("placeholder", "Search PDF, image, JSON, hash…")
              .attr("autofocus", "")
              .value(model.paletteQuery)
              .on("input", ({ value }) => Message.PaletteQueryChanged({ query: value })),
            h.button
              .class(
                "min-h-8 rounded-md border border-hairline bg-card-2 px-2 font-mono text-xs text-ink-3 transition-colors hover:bg-surface",
              )
              .attr("type", "button")
              .attr("aria-label", "Close search")
              .on("click", Message.ClosedPalette())
              .children("Esc"),
          ),
        h.ul
          .class("my-1.5 max-h-[min(52vh,420px)] list-none overflow-auto p-0")
          .children(
            ...results.map((tool) =>
              h.li
                .key(tool.slug)
                .children(
                  h.a
                    .class(
                      "grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-md px-2.5 py-2 text-ink no-underline hover:bg-card-2",
                    )
                    .attr("href", toolHref(tool.slug))
                    .on("click", Message.ClosedPalette())
                    .children(
                      h.span.class("font-semibold").children(tool.name),
                      h.span
                        .class("font-mono text-[10px] uppercase text-ink-3")
                        .children(CATEGORY_LABELS[tool.primaryCategory]),
                      h.span
                        .class("col-span-full text-xs text-ink-3")
                        .children(tool.description),
                    ),
                ),
            ),
          ),
        results.length === 0
          ? h.p.class("mx-1.5 my-1 font-mono text-xs text-ink-3").children("No tool matches that search yet.")
          : h.p
              .class("mx-1.5 my-1 font-mono text-xs text-ink-3")
              .children("Enter opens · Esc closes · results come from the eager metadata index"),
      ),
    )
}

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
          Button(h, { onPress: Message.DismissedToast() })
            .class(
              "inline-flex h-8 items-center rounded-md border border-hairline bg-card-2 px-2 text-xs font-medium text-ink-2 transition-colors hover:bg-surface",
            )
            .children("Dismiss"),
        )

const Footer = (h: Html.H<Message>) =>
  h.footer
    .class(
      "mx-auto flex w-full max-w-[1320px] flex-wrap justify-between gap-4 border-t border-hairline px-4 py-5 text-xs text-ink-3 sm:px-6",
    )
    .children(
      h.p.class("m-0").children("Liteutils · tools that stay on your device."),
      h.p
        .class("m-0")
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
