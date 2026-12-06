import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  categoryHref,
  getCategory,
  relatedTools,
  toolHref,
  toolsByCategory,
  type CatalogTool,
} from "@liteutils/tools-catalog"
import { Icon } from "../Icon.ts"
import { toolIcon } from "../toolIcons.ts"
import { Badge, IconButton, buttonClassName } from "../ui/index.ts"

export interface ChainCrumb {
  readonly id: string
  readonly tool: string
  readonly name: string
}

export interface ToolHeaderProps<Msg> {
  readonly tool: CatalogTool
  /** Whether this tool is in the local favorites list. */
  readonly favorite: boolean
  /** The host reports the current state; the shell only presents it. */
  readonly statusLabel?: string | undefined
  /** The primary and secondary actions for the current host. */
  readonly actions?: View.Input<Msg> | undefined
  /** The active chain session, from the eager shell state. */
  readonly chain?: ReadonlyArray<ChainCrumb> | undefined
}

const relatedHrefs = (
  tool: CatalogTool,
): ReadonlyArray<{
  readonly href: string
  readonly label: string
  readonly group: string
}> => {
  const seen = new Set<string>([tool.slug])
  const links: Array<{ href: string; label: string; group: string }> = []

  // Sibling presets share an implementation. Legacy workbench slugs all say
  // `impl: "legacy"`, so they are not siblings of one another.
  if (tool.kind !== "legacy") {
    for (const candidate of toolsByCategory(tool.category)) {
      if (candidate.impl !== tool.impl || seen.has(candidate.slug)) continue
      seen.add(candidate.slug)
      links.push({
        href: toolHref(candidate.slug),
        label: candidate.name,
        group: "Same implementation",
      })
    }
  }

  for (const candidate of relatedTools(tool.slug)) {
    if (seen.has(candidate.slug)) continue
    seen.add(candidate.slug)
    links.push({ href: toolHref(candidate.slug), label: candidate.name, group: "Related" })
  }

  for (const candidate of toolsByCategory(tool.category)) {
    if (!candidate.featured || seen.has(candidate.slug)) continue
    seen.add(candidate.slug)
    links.push({ href: toolHref(candidate.slug), label: candidate.name, group: "Featured here" })
    if (links.filter((link) => link.group === "Featured here").length >= 4) break
  }

  return links
}

const relatedMenu = <Msg>(h: Html.H<Msg>, tool: CatalogTool) => {
  const links = relatedHrefs(tool)
  const groups = [...new Set(links.map((link) => link.group))]
  return h.details.class("related-menu relative").children(
    h.summary
      .class(
        Html.classNames(
          buttonClassName({ variant: "secondary", size: "lg", shape: "compact" }),
          "cursor-pointer list-none",
        ),
      )
      .attr("aria-haspopup", "menu")
      .children(
        h.span.class("hidden sm:inline").children("Related"),
        Icon(h, "chevron-down", "size-3"),
      ),
    h.div
      .class(
        "absolute right-0 z-50 mt-1 flex w-64 flex-col gap-1 rounded-[var(--radius-field)] border border-hairline-2 bg-canvas p-1 text-ink shadow-pop",
      )
      .attr("role", "menu")
      .children(
        ...groups.flatMap((group) => [
          h.p
            .key(`label-${group}`)
            .class(
              "m-0 px-2 pb-1 pt-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3",
            )
            .children(group),
          ...links
            .filter((link) => link.group === group)
            .map((link) =>
              h.a
                .key(link.href)
                .class(
                  "flex min-h-8 items-center justify-between gap-2 rounded-md px-2 text-sm text-ink-2 no-underline hover:bg-surface hover:text-ink",
                )
                .attr("href", link.href)
                .attr("role", "menuitem")
                .children(h.span.class("truncate").children(link.label), h.span.children("→")),
            ),
        ]),
        links.length === 0
          ? h.p.class("m-0 px-2 py-1.5 text-xs text-ink-3").children("No related tools yet.")
          : null,
      ),
  )
}

/**
 * The sticky tool header (UI_SPEC §1): icon, category, 20 px H1, favorite,
 * share, related menu, the host's actions slot and a state pill. The header
 * never carries the privacy statement; that belongs to the status line.
 */
const breadcrumb = <Msg>(h: Html.H<Msg>, chain: ReadonlyArray<ChainCrumb>) =>
  h.nav
    .class("flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0 text-[11px] text-ink-3")
    .attr("aria-label", "Chain")
    .attr("data-testid", "chain-breadcrumb")
    .children(
      ...chain.flatMap((crumb, index) => {
        const current = index === chain.length - 1
        const link = current
          ? h.span
              .key(crumb.id)
              .class("inline-flex min-w-0 items-center gap-1 font-medium text-ink")
              .attr("aria-current", "page")
              .children(
                h.span.class("text-accent").attr("aria-hidden", "true").children("◉"),
                h.span.class("truncate").children(crumb.name),
              )
          : h.a
              .key(crumb.id)
              .class("truncate text-ink-3 no-underline hover:text-ink hover:underline")
              .attr("href", toolHref(crumb.tool))
              .attr("data-chain-crumb", crumb.id)
              .children(crumb.name)
        return index === 0
          ? [link]
          : [
              h.span
                .key(`separator-${crumb.id}`)
                .class("shrink-0 text-ink-4")
                .attr("aria-hidden", "true")
                .children("›"),
              link,
            ]
      }),
    )

export const ToolHeader = <Msg>(h: Html.H<Msg>, props: ToolHeaderProps<Msg>) => {
  const { tool } = props
  const category = getCategory(tool.category)
  const chain =
    props.chain !== undefined && props.chain.length > 1 && props.chain.at(-1)?.tool === tool.slug
      ? props.chain
      : []
  return h.header
    .class(
      "tool-header sticky top-14 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-md lg:top-0",
    )
    .attr("data-testid", "tool-header")
    .children(
      h.div
        .class("flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6")
        .children(
          h.span
            .class("grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border")
            .style(
              category === undefined
                ? {}
                : {
                    color: category.accent,
                    background: `${category.accent}14`,
                    borderColor: `${category.accent}33`,
                  },
            )
            .children(Icon(h, toolIcon(tool), "size-5")),
          h.div.class("flex min-w-0 flex-1 flex-col").children(
            chain.length === 0 ? null : breadcrumb(h, chain),
            h.a
              .class(
                "truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3 no-underline hover:text-ink",
              )
              .attr("href", categoryHref(tool.category))
              .children(category?.name ?? tool.category),
            h.h1
              .class("m-0 truncate text-xl font-semibold leading-tight tracking-tight text-ink")
              .children(tool.name),
          ),
          h.div
            .class("flex w-full flex-wrap items-center justify-end gap-1.5 sm:ml-auto sm:w-auto")
            .children(
              IconButton(h, {
                label: `Favorite ${tool.name}`,
                size: "lg",
                variant: "quiet",
              })
                .attr("data-favorite-tool", tool.slug)
                .attr("aria-pressed", props.favorite ? "true" : "false")
                .children(Icon(h, "star")),
              IconButton(h, {
                label: "Copy link to this tool",
                size: "lg",
                variant: "quiet",
              })
                .attr("data-copy-link", "")
                .children(Icon(h, "share")),
              relatedMenu(h, tool),
              props.actions === undefined
                ? null
                : h.div.class("flex items-center gap-1.5").children(props.actions),
              h.span
                .class("hidden md:inline-flex")
                .children(
                  Badge(h, { tone: "success", size: "md", shape: "pill" }).children(
                    h.span.class("size-1.5 rounded-full bg-ok").attr("aria-hidden", "true"),
                    props.statusLabel ?? "Ready",
                  ),
                ),
              h.span
                .class("sr-only")
                .attr("data-copy-status", "")
                .attr("role", "status")
                .attr("aria-live", "polite"),
            ),
        ),
    )
}
