import { Html } from "effect/ui/html"
import {
  CATEGORIES,
  TOOL_INDEX,
  categoryHref,
  toolHref,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import { Icon, isIconName } from "../Icon.ts"
import { PrivacyStamp } from "../shell/PrivacyStamp.ts"
import { Badge, Card, buttonClassName, cardClassName } from "../ui/index.ts"

export interface HomePageProps<Msg> {
  readonly onOpenSearch: NoInfer<Msg>
}

const featured = TOOL_INDEX.filter((tool) => tool.featured).slice(0, 12)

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

/**
 * The home page from UI_SPEC §2: one H1, a search entry, curated tools, then
 * the category grid. It intentionally never renders every tool card; the
 * all-tools page is the exhaustive directory.
 */
export const HomePage = <Msg>(h: Html.H<Msg>, props: HomePageProps<Msg>) =>
  h.div.class("page home-page").children(
    h.section
      .class(
        "hero flex flex-col gap-8 border-b border-hairline pb-10 pt-2 sm:pb-12 lg:flex-row lg:items-start lg:justify-between",
      )
      .children(
        h.div.class("flex max-w-[780px] flex-col gap-5").children(
          h.p
            .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
            .children(`A local-first desk · ${CATEGORIES.length} categories · no uploads`),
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
              "A warm little workbench for the small jobs: merge a PDF, trim a clip, settle a recipe, check a hash. Every byte stays on your device, and every category opens offline.",
            ),
          h.div.class("flex flex-col gap-2 sm:flex-row sm:items-center").children(
            h.button
              .class(
                Html.classNames(
                  "flex h-11 w-full max-w-md items-center gap-2 rounded-[var(--radius-field)]",
                  "border border-hairline bg-card px-3 text-sm text-ink-3 transition-colors",
                  "hover:border-hairline-2 hover:text-ink",
                ),
              )
              .attr("type", "button")
              .on("click", props.onOpenSearch)
              .children(
                Icon(h, "search"),
                h.span.class("flex-1 text-left").children(`Search ${TOOL_INDEX.length} tools`),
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
          ),
          h.dl
            .class("flex flex-wrap gap-x-8 gap-y-3 border-t border-hairline pt-4")
            .children(
              h.div
                .class("flex flex-col-reverse gap-0.5")
                .children(
                  h.dt
                    .class("text-xl font-semibold leading-none tracking-tight text-ink")
                    .children(String(TOOL_INDEX.length)),
                  h.dd.class("m-0 text-[11px] text-ink-3").children("tool pages"),
                ),
              h.div
                .class("flex flex-col-reverse gap-0.5")
                .children(
                  h.dt
                    .class("text-xl font-semibold leading-none tracking-tight text-ink")
                    .children(String(CATEGORIES.length)),
                  h.dd.class("m-0 text-[11px] text-ink-3").children("categories"),
                ),
              h.div
                .class("flex flex-col-reverse gap-0.5")
                .children(
                  h.dt
                    .class("text-xl font-semibold leading-none tracking-tight text-ink")
                    .children("0"),
                  h.dd.class("m-0 text-[11px] text-ink-3").children("bytes uploaded"),
                ),
            ),
        ),
        PrivacyStamp(h, {
          detail:
            "connect-src 'none'. No uploads, no analytics, no third-party fonts. Every tool chunk and recipe runs in this tab, and the shell can be served from the offline cache.",
        }).attr("data-testid", "requests-stamp"),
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
          "connect-src 'none'. No uploads, no analytics, no third-party fonts. The page proves it by staying inside this tab, even with the network switched off.",
      }).attr("data-testid", "proof-requests-stamp"),
    ),
  )
