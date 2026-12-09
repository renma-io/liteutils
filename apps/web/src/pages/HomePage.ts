import { Html } from "effect/ui/html"
import {
  CATEGORIES,
  TOOL_INDEX,
  categoryHref,
  getTool,
  toolHref,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import { HomeDropLazy } from "../home/HomeDropLazy.ts"
import { HeroRecipe } from "../home/HeroRecipe.ts"
import { ISSUES_URL, REPO_URL } from "../github.ts"
import { Icon, isIconName } from "../Icon.ts"
import type { HistoryState } from "../historyStore.ts"
import { PrivacyStamp } from "../shell/PrivacyStamp.ts"
import { Badge, Card, buttonClassName, cardClassName } from "../ui/index.ts"

export interface HomeStagedFile {
  readonly id: string
  readonly name: string
  readonly size: number
}

export interface HomePageProps<Msg> {
  readonly onOpenSearch: NoInfer<Msg>
  readonly onToolChosen: (slug: string) => NoInfer<Msg>
  readonly onFilesStaged: (files: ReadonlyArray<HomeStagedFile>) => NoInfer<Msg>
  readonly onFilesRejected: (reason: string) => NoInfer<Msg>
  readonly favorites: ReadonlyArray<string>
  readonly history: HistoryState
}

const featured = TOOL_INDEX.filter((tool) => tool.featured).slice(0, 12)

/** Hero proof points, read from the catalog so they never go stale. */
const CHAINABLE_COUNT = TOOL_INDEX.filter((tool) => tool.io !== null).length
const STACKABLE_COUNT = TOOL_INDEX.filter((tool) => tool.io?.in.type === "files").length

/** Warm the drop chunk before hydration so its prerendered card adopts at once. */
export const preloadHomeDrop = (): Promise<void> => HomeDropLazy.preload()

const personalLinkClass = Html.classNames(
  "flex min-h-10 items-center justify-between gap-3 rounded-[var(--radius-field)]",
  "border border-transparent px-2.5 py-1.5 text-sm text-ink-2 no-underline",
  "transition-colors hover:border-hairline hover:bg-card hover:text-ink",
)

const categoryCard = <Msg>(h: Html.H<Msg>, category: (typeof CATEGORIES)[number]) => {
  const tools = toolsByCategory(category.id)
  return h.div
    .key(category.id)
    .class(cardClassName({ padding: "none", clip: true, className: "flex flex-col" }))
    .children(
      h.a
        .class("drawer-card flex flex-col gap-1 border-b border-hairline p-4 no-underline")
        .attr("href", categoryHref(category.id))
        .children(
          h.span.class("flex items-center justify-between gap-3").children(
            h.span.class("flex items-center gap-2").children(
              h.span
                .class("grid size-9 place-items-center rounded-[var(--radius-field)] border")
                .style({
                  color: category.accent,
                  background: `${category.accent}14`,
                  borderColor: `${category.accent}33`,
                })
                .children(Icon(h, isIconName(category.icon) ? category.icon : "folder", "size-5")),
              h.span
                .class("text-[15px] font-semibold tracking-tight text-ink")
                .children(category.name),
            ),
            h.span.class("font-mono text-[11px] text-ink-3").children(`${tools.length}`),
          ),
          h.span.class("text-xs leading-relaxed text-ink-3").children(category.tagline),
        ),
      tools.length === 0
        ? h.p.class("m-0 p-4 text-xs text-ink-3").children("No tool pages here yet.")
        : h.ul
            .class("m-0 flex list-none flex-col p-1.5")
            .children(
              ...tools
                .slice(0, 4)
                .map((tool) =>
                  h.li
                    .key(tool.slug)
                    .children(
                      h.a
                        .class(
                          "flex min-h-8 items-center justify-between gap-2 rounded-md px-2 text-[13px] text-ink-2 no-underline hover:bg-surface hover:text-ink",
                        )
                        .attr("href", toolHref(tool.slug))
                        .children(
                          h.span.class("truncate").children(tool.name),
                          h.span.class("shrink-0 text-ink-4").children("→"),
                        ),
                    ),
                ),
            ),
      tools.length > 4
        ? h.a
            .class(
              "mt-auto flex min-h-9 items-center gap-1 border-t border-hairline px-3 text-xs font-medium text-accent no-underline hover:bg-surface",
            )
            .attr("href", categoryHref(category.id))
            .children(`All ${tools.length}`, Icon(h, "arrow-right", "size-3"))
        : null,
    )
}

const personalSection = <Msg>(h: Html.H<Msg>, props: HomePageProps<Msg>) => {
  const recentTools = props.history.tools
    .flatMap((item) => {
      const tool = getTool(item.slug)
      return tool === undefined ? [] : [tool]
    })
    .slice(0, 6)
  const recentFiles = props.history.files.slice(0, 4)
  const favoriteTools = props.favorites
    .flatMap((slug) => {
      const tool = getTool(slug)
      return tool === undefined ? [] : [tool]
    })
    .slice(0, 6)

  if (recentTools.length === 0 && recentFiles.length === 0 && favoriteTools.length === 0) {
    return h.p
      .class("m-0 border-b border-hairline py-5 text-sm leading-relaxed text-ink-3")
      .attr("data-testid", "home-personal-empty")
      .children(
        "Recent tools, recent files and favorites will collect here as you work. They stay in this browser and never become a profile on a server.",
      )
  }

  const heading = (title: string, href: string, label: string) =>
    h.div
      .class("flex items-center justify-between gap-3")
      .children(
        h.h2.class("m-0 text-base font-semibold tracking-tight text-ink").children(title),
        h.a
          .class("text-xs font-medium text-accent no-underline hover:underline")
          .attr("href", href)
          .children(label),
      )

  return h.section
    .class("border-b border-hairline py-8")
    .attr("data-testid", "home-personal")
    .children(
      h.div.class("grid gap-6 lg:grid-cols-2").children(
        recentTools.length === 0 && recentFiles.length === 0
          ? null
          : h.div.class("flex flex-col gap-2").children(
              heading("Pick up where you left off", "/recent", "All recent"),
              h.ul
                .class("m-0 flex list-none flex-col gap-0.5 p-0")
                .attr("data-testid", "home-recent")
                .children(
                  ...recentTools.map((tool) =>
                    h.li.key(`tool-${tool.slug}`).children(
                      h.a
                        .class(personalLinkClass)
                        .attr("href", toolHref(tool.slug))
                        .attr("data-home-recent-tool", tool.slug)
                        .children(
                          h.span
                            .class("flex min-w-0 items-center gap-2")
                            .children(
                              Icon(h, "clock", "size-3.5"),
                              h.span.class("truncate").children(tool.name),
                            ),
                          h.span.class("shrink-0 text-ink-4").children("→"),
                        ),
                    ),
                  ),
                  ...recentFiles.map((file) =>
                    h.li.key(`file-${file.id}`).children(
                      h.a
                        .class(personalLinkClass)
                        .attr("href", "/desk")
                        .attr("data-home-recent-file", file.id)
                        .children(
                          h.span
                            .class("flex min-w-0 items-center gap-2")
                            .children(
                              Icon(h, "file", "size-3.5"),
                              h.span.class("truncate").children(file.name),
                            ),
                          h.span
                            .class("shrink-0 font-mono text-[10px] text-ink-4")
                            .children("Desk"),
                        ),
                    ),
                  ),
                ),
            ),
        favoriteTools.length === 0
          ? null
          : h.div.class("flex flex-col gap-2").children(
              heading("Favorites", "/favorites", "All favorites"),
              h.ul
                .class("m-0 flex list-none flex-col gap-0.5 p-0")
                .attr("data-testid", "home-favorites")
                .children(
                  ...favoriteTools.map((tool) =>
                    h.li.key(tool.slug).children(
                      h.a
                        .class(personalLinkClass)
                        .attr("href", toolHref(tool.slug))
                        .attr("data-home-favorite", tool.slug)
                        .children(
                          h.span
                            .class("flex min-w-0 items-center gap-2")
                            .children(
                              Icon(h, "star", "size-3.5"),
                              h.span.class("truncate").children(tool.name),
                            ),
                          h.span.class("shrink-0 text-ink-4").children("→"),
                        ),
                    ),
                  ),
                ),
            ),
      ),
    )
}

/**
 * The home page from UI_SPEC §2: one H1, search, the universal drop, curated
 * tools, the personal lists and the category grid. It intentionally never
 * renders every tool card; the all-tools page is the exhaustive directory.
 */
export const HomePage = <Msg>(h: Html.H<Msg>, props: HomePageProps<Msg>) =>
  h.div.class("page home-page").children(
    h.section
      .class(
        "hero flex flex-col gap-8 border-b border-hairline pb-10 pt-2 sm:pb-12 xl:flex-row xl:items-stretch xl:gap-12",
      )
      .children(
        h.div
          .class("flex min-w-0 max-w-[1040px] flex-col gap-5 xl:flex-1 xl:justify-center")
          .children(
            h.div
              .class("flex flex-wrap items-center gap-x-3 gap-y-2")
              .children(
                h.p
                  .class(
                    "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
                  )
                  .children("A local-first desk"),
                h.a
                  .class(
                    "hero-oss inline-flex items-center gap-1.5 rounded-full border border-hairline bg-card px-2.5 py-1 text-xs font-medium text-ink-2 no-underline transition-colors hover:border-hairline-2 hover:text-ink",
                  )
                  .attr("href", REPO_URL)
                  .attr("target", "_blank")
                  .attr("rel", "noopener noreferrer")
                  .attr("data-testid", "hero-open-source")
                  .children(
                    Icon(h, "github", "size-3.5"),
                    "Open source",
                    h.span.class("text-ink-4").attr("aria-hidden", "true").children("·"),
                    Icon(h, "star", "size-3 hero-oss-star"),
                    "Star on GitHub",
                  ),
              ),
            h.h1
              .class("hero-statement")
              .children(
                h.span
                  .class("hero-slide")
                  .children(
                    h.span
                      .class("hero-headline")
                      .children(
                        h.span.class("hero-mark").children(`${TOOL_INDEX.length} tools`),
                        ". Pick one.",
                      ),
                    h.span
                      .class("hero-sub")
                      .attr("aria-hidden", "true")
                      .children("PDFs, images, text, data. One job per tool."),
                  ),
                h.span
                  .class("hero-slide")
                  .children(
                    h.span
                      .class("hero-headline")
                      .children("Build a ", h.span.class("hero-mark").children("recipe"), "."),
                    h.span
                      .class("hero-sub")
                      .attr("aria-hidden", "true")
                      .children(`${CHAINABLE_COUNT} tools snap together. Set the steps once.`),
                  ),
                h.span
                  .class("hero-slide")
                  .children(
                    h.span
                      .class("hero-headline")
                      .children(
                        "Run ",
                        h.span.class("hero-mark").children("200 files"),
                        " at once.",
                      ),
                    h.span
                      .class("hero-sub")
                      .attr("aria-hidden", "true")
                      .children(`Drop in a stack. ${STACKABLE_COUNT} tools run on many files.`),
                  ),
                h.span
                  .class("hero-slide")
                  .children(
                    h.span
                      .class("hero-headline")
                      .children(h.span.class("hero-mark").children("Save"), " it. Reuse it."),
                    h.span
                      .class("hero-sub")
                      .attr("aria-hidden", "true")
                      .children("Kept on your device. Run it again any time."),
                  ),
              ),
            h.p
              .class("hero-stamp")
              .children(
                Icon(h, "lock", "size-3.5"),
                h.span.children("Every byte stays on your device."),
              ),
            h.div.class("flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center").children(
              h.button
                .class(
                  Html.classNames(
                    "flex h-11 w-full min-w-0 items-center gap-2 sm:flex-1 rounded-[var(--radius-field)]",
                    "border border-hairline bg-card px-3 text-sm text-ink-3 transition-colors",
                    "hover:border-hairline-2 hover:text-ink",
                  ),
                )
                .attr("type", "button")
                .on("click", props.onOpenSearch)
                .children(
                  Icon(h, "search"),
                  h.span.class("flex-1 truncate text-left").children("Search tools and recipes"),
                  h.kbd
                    .class(
                      "rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px]",
                    )
                    .attr("aria-hidden", "true")
                    .children("⌘K"),
                ),
              h.a
                .class(buttonClassName({ variant: "secondary" }))
                .attr("href", "/tools")
                .children("All tools", Icon(h, "arrow-right", "size-4")),
              h.a
                .class(`${buttonClassName({ variant: "quiet", size: "md" })} hidden xl:inline-flex`)
                .attr("href", "/recipes")
                .children("Recipes"),
              h.a
                .class(`${buttonClassName({ variant: "quiet", size: "md" })} hidden xl:inline-flex`)
                .attr("href", "/stacks")
                .children("Stacks"),
            ),
          ),
        HeroRecipe(h),
      ),
    h.section.class("border-b border-hairline py-8").children(
      HomeDropLazy(h, {
        onEmit: {
          Staged: ({ files }) => props.onFilesStaged(files),
          Chosen: ({ slug }) => props.onToolChosen(slug),
          Rejected: ({ reason }) => props.onFilesRejected(reason),
        },
        fallback: () =>
          h.p
            .class("m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3")
            .children("Loading the local drop card…"),
      }),
    ),
    h.section.class("border-b border-hairline py-10").children(
      h.div
        .class("mb-5 flex flex-wrap items-end justify-between gap-3")
        .children(
          h.div.children(
            h.p
              .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
              .children("Start here"),
            h.h2
              .class("m-0 text-2xl font-semibold tracking-tight text-ink")
              .children("Twelve tools with a clear job"),
          ),
          h.a
            .class("text-xs font-medium text-accent no-underline hover:underline")
            .attr("href", "/tools")
            .children("Browse every tool"),
        ),
      h.div.class("grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3").children(
        ...featured.map((tool) =>
          h.a
            .key(tool.slug)
            .class(
              "flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 no-underline transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink",
            )
            .attr("href", toolHref(tool.slug))
            .children(
              h.span.class("truncate").children(tool.name),
              Badge(h, { tone: "neutral", size: "sm" }).children(tool.kind),
            ),
        ),
      ),
    ),
    personalSection(h, props),
    h.section
      .id("drawers")
      .class("scroll-mt-24 border-b border-hairline py-10")
      .children(
        h.div
          .class("mb-5 flex flex-wrap items-end justify-between gap-3")
          .children(
            h.div.children(
              h.p
                .class(
                  "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3",
                )
                .children("The drawers"),
              h.h2
                .class("m-0 text-2xl font-semibold tracking-tight text-ink")
                .children("Every category, in plain language"),
            ),
            h.a
              .class("text-xs font-medium text-accent no-underline hover:underline")
              .attr("href", "/tools")
              .children("All tools"),
          ),
        h.div
          .class("grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3")
          .children(...CATEGORIES.map((category) => categoryCard(h, category))),
      ),
    Card(h, {
      as: "section",
      padding: "lg",
      className: Html.classNames(
        "proof-strip mt-8 grid gap-6 sm:p-8",
        "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center",
      ),
    }).children(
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
      h.div
        .class("proof-notes flex flex-col gap-2")
        .children(
          h.p
            .class("m-0 text-sm leading-relaxed text-ink-2")
            .children(
              "Tool pages ship with a local-only network rule. The result appears in the same tab, because there is no upload endpoint to call.",
            ),
          h.p
            .class("m-0 text-sm leading-relaxed text-ink-2")
            .children(
              "Install the desk once and the shell, categories and used tools keep working on a plane, a train, or a bad hotel Wi-Fi.",
            ),
          h.a
            .class("text-sm font-medium text-accent no-underline hover:underline")
            .attr("href", "/privacy")
            .children("Read how the proof works"),
        ),
      PrivacyStamp(h, {
        detail:
          "connect-src 'self' for same-origin assets only, never another origin. No uploads, no analytics, no third-party fonts. The page proves it by staying inside this tab, even with the network switched off.",
      }).attr("data-testid", "requests-stamp"),
    ),
    h.p
      .class("m-0 flex flex-wrap items-center gap-x-3 gap-y-1 py-6 text-sm text-ink-3")
      .attr("data-testid", "home-open-source")
      .children(
        Icon(h, "github", "size-4"),
        h.span.children("Free and open source."),
        h.a
          .class("font-medium text-accent no-underline hover:underline")
          .attr("href", REPO_URL)
          .attr("target", "_blank")
          .attr("rel", "noopener noreferrer")
          .children("Star Liteutils on GitHub"),
        h.span.attr("aria-hidden", "true").children("·"),
        h.a
          .class("font-medium text-accent no-underline hover:underline")
          .attr("href", ISSUES_URL)
          .attr("target", "_blank")
          .attr("rel", "noopener noreferrer")
          .children("Report an issue"),
      ),
  )
