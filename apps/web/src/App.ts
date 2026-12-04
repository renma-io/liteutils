import { ByteSize, Schema } from "effect"
import { Command, Head, UiSchema } from "effect/ui"
import { Html, HtmlHead, HtmlSubscription } from "effect/ui/html"
import { Button, FileDrop, VirtualGrid } from "effect/ui/kit"
import {
  CATEGORY_LABELS,
  TOOL_TIMEOUT_MS,
  inputModeUsesFiles,
  inputModeUsesText,
} from "@liteutils/domain"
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
import { ToolPageFrame } from "./ToolPageFrame.ts"
import { AppRoute } from "./routes.ts"

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})

const Model = Schema.Struct({
  paletteOpen: Schema.Boolean,
  paletteQuery: Schema.String,
  pwaOnline: Schema.Boolean,
  updateReady: Schema.Boolean,
  staged: Schema.Array(StagedFile),
  toast: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ToggledPalette: {},
  ClosedPalette: {},
  PaletteQueryChanged: { query: Schema.String },
  PwaChanged: { online: Schema.Boolean, updateReady: Schema.Boolean },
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
      return "Liteutils — local-first browser tools"
    case "Category":
      return `${getCategory(route.params.category)?.name ?? "Category"} tools — Liteutils`
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.seoTitle ?? "Tool not found — Liteutils"
    }
    case "NotFound":
      return "Page not found — Liteutils"
    default:
      return "Liteutils"
  }
}

const descriptionOf = (route: typeof AppRoute.Type): string => {
  switch (route._tag) {
    case "Home":
      return "PDF, image, video, developer, data, and text tools that run entirely in your browser. No uploads."
    case "Category": {
      const category = getCategory(route.params.category)
      return category?.description ?? "Private browser tools by Liteutils."
    }
    case "Tool": {
      const tool = getTool(route.params.slug)
      return tool?.seoDescription ?? "This tool does not exist."
    }
    case "NotFound":
      return "The page you requested does not exist."
    default:
      return "Private browser tools by Liteutils."
  }
}

const navItems = CATEGORIES.slice(0, 8)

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
    )

  return h.header.class("site-header").children(
    h.div.class("brand-row").children(
      h.a
        .class("brand")
        .attr("href", "/")
        .children(h.span.class("brand-mark").children("L"), h.span.children("Liteutils")),
      nav,
      h.div.class("header-actions").children(
        h.button
          .class("search-trigger")
          .attr("type", "button")
          .attr("aria-label", "Search tools")
          .on("click", Message.ToggledPalette())
          .children(h.span.children("Search tools"), h.kbd.children("⌘K")),
        h.div
          .class("status-pill")
          .attr("title", "Every file stays in this tab.")
          .children(
            h.span.class(`status-dot ${model.pwaOnline ? "is-online" : "is-offline"}`),
            h.span.children(
              model.updateReady
                ? "Update available · reload"
                : model.pwaOnline
                  ? "Offline-ready · 0 bytes uploaded"
                  : "Offline · local only",
            ),
          ),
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
      h.p.children(tool.shortDescription),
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
    h.section
      .class("hero")
      .children(
        h.div.class("eyebrow").children("Local-first · Effect v4 · no uploads"),
        h.h1.children(
          "The small tools you need, ",
          h.span.class("hero-accent").children("without the upload."),
        ),
        h.p
          .class("hero-copy")
          .children(
            "Merge a PDF, trim a clip, format JSON, or build an invoice. Every byte stays on your device, and the whole catalog works offline.",
          ),
        h.div
          .class("hero-actions")
          .children(
            h.a
              .class("primary-button")
              .attr("href", "#tool-directory")
              .children("Browse the directory"),
            h.button
              .class("secondary-button")
              .attr("type", "button")
              .on("click", Message.ToggledPalette())
              .children("Open ⌘K search"),
          ),
        h.dl
          .class("hero-stats")
          .children(
            h.div.children(h.dt.children("144"), h.dd.children("tools planned")),
            h.div.children(h.dt.children("0"), h.dd.children("bytes uploaded")),
            h.div.children(h.dt.children("12"), h.dd.children("categories")),
            h.div.children(h.dt.children("100%"), h.dd.children("offline capable")),
          ),
      ),
    h.section
      .class("category-strip")
      .attr("aria-label", "Categories")
      .children(
        ...CATEGORIES.map((category) =>
          h.a
            .key(category.id)
            .class("category-chip")
            .attr("href", categoryHref(category.id))
            .children(
              h.span.class("category-dot").attr("style", `background:${category.accent}`),
              h.span.children(category.name),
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
              h.h2.children("Start with a tool"),
            ),
            h.p.children(
              "The grid only renders the cards in view, even when the catalog grows to 144.",
            ),
          ),
        ToolGrid(h, searchTools("", 18)),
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
        h.span.children(category?.name ?? "Category"),
      ),
    h.header
      .class("page-hero")
      .children(
        h.p.class("eyebrow").children("Category"),
        h.h1.children(category?.name ?? "Tools"),
        h.p.children(category?.description ?? ""),
        h.p.class("category-count").children(`${tools.length} tools in this boilerplate seed`),
      ),
    h.section.class("directory").children(ToolGrid(h, tools)),
  )
}

const ToolInputSummary = (h: Html.H<Message>, tool: ToolManifest) => {
  if (inputModeUsesFiles(tool.inputMode)) {
    return h.div
      .class("drop-target")
      .children(
        h.p.children(
          inputModeUsesText(tool.inputMode)
            ? "Drop files or paste text in the workbench."
            : "Drop files anywhere on this page.",
        ),
        h.p
          .class("muted")
          .children(
            tool.acceptExtensions.length === 0
              ? `Accepts ${tool.acceptMimes.join(" · ")}`
              : `Accepts ${tool.acceptExtensions.join(" · ")}`,
          ),
      )
  }

  if (inputModeUsesText(tool.inputMode)) {
    return h.div
      .class("drop-target")
      .children(
        h.p.children("Text in, result out."),
        h.p.class("muted").children("Paste into the workbench. Nothing leaves this tab."),
      )
  }

  return h.div
    .class("drop-target")
    .children(
      h.p.children("No input needed."),
      h.p.class("muted").children("This tool computes its result locally."),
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
                h.span.class("badge").children(tool.engineId),
                h.span
                  .class("badge")
                  .children(
                    tool.capabilities.includes("network-opt-in")
                      ? "network opt-in"
                      : "runs locally",
                  ),
                h.span.class("badge").children("no account"),
              ),
            h.h1.children(tool.name),
            h.p.children(tool.shortDescription),
          ),
        ToolInputSummary(h, tool),
      ),
    ToolPageFrame(h, {
      key: tool.slug,
      props: {
        slug: tool.slug,
        engineId: tool.engineId,
        archetype: tool.archetype,
        inputMode: tool.inputMode,
        timeoutMs: TOOL_TIMEOUT_MS,
        staged,
      },
    }),
    h.section
      .class("tool-notes")
      .children(
        h.h2.children("Why this stays private"),
        h.p.children(
          "The browser fetches the tool chunk and any engine WASM once, then every operation runs in this tab. There is no upload endpoint to misconfigure.",
        ),
        h.p
          .class("muted")
          .children(
            "This scaffold keeps the SEO chrome and workbench eager, while the engine implementation is loaded from a per-category lazy chunk.",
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
  const results = searchTools(model.paletteQuery, 14)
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
                      h.span.class("result-description").children(tool.shortDescription),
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
  init: () => ({
    paletteOpen: false,
    paletteQuery: "",
    pwaOnline: true,
    updateReady: false,
    staged: [],
    toast: null,
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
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
        return { ...model, pwaOnline: message.online, updateReady: message.updateReady }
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
    Head.title(titleOf($.props.route)),
    HtmlHead.meta({ name: "description", content: descriptionOf($.props.route) }),
    HtmlHead.meta({ property: "og:title", content: titleOf($.props.route) }),
    HtmlHead.meta({ property: "og:description", content: descriptionOf($.props.route) }),
    HtmlHead.meta({ property: "og:type", content: "website" }),
    HtmlHead.link({
      rel: "canonical",
      href: `https://liteutils.site${pathOf($.props.route)}`,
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
  subscriptions: () => [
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
      }),
    ),
  ],
  view: (h, model) => {
    const route = h.props.route
    const page =
      route._tag === "Home"
        ? HomeDirectory(h)
        : route._tag === "Category"
          ? CategoryPage(h, route.params.category)
          : route._tag === "Tool"
            ? ToolPage(h, route.params.slug, model.staged)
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
