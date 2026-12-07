import type { View } from "effect/ui"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { TOOL_TIMEOUT_MS, inputModeUsesFiles, inputModeUsesText } from "@liteutils/domain"
import {
  getCategory,
  getTool,
  relatedTools,
  toolHref,
  type CatalogTool,
} from "@liteutils/tools-catalog"
import { LegacyHost, preloadLegacyHost } from "../hosts/LegacyHost.ts"
import { computeHostFor } from "../hosts/ComputeHostLoader.ts"
import { jobHostFor } from "../hosts/JobHostLoader.ts"
import { workspaceHostFor } from "../hosts/WorkspaceHostLoader.ts"
import { Icon } from "../Icon.ts"
import type { RecipeSearchEntry } from "../recipes/types.ts"
import { StatusLine } from "../shell/StatusLine.ts"
import { ToolHeader } from "../shell/ToolHeader.ts"
import { NotFoundPage } from "./NotFoundPage.ts"

const ToolRecipesLazy = Component.lazy("ToolRecipes", () =>
  import("./ToolRecipes.ts").then((module) => module.ToolRecipes),
)

export interface ToolPageProps<Msg> {
  readonly slug: string
  readonly favorite: boolean
  readonly staged: ReadonlyArray<{
    readonly id: string
    readonly name: string
    readonly size: number
  }>
  readonly recipes?: ReadonlyArray<RecipeSearchEntry> | undefined
  readonly chain?: ReadonlyArray<{
    readonly id: string
    readonly tool: string
    readonly name: string
  }>
  readonly actions?: View.Input<Msg> | undefined
}

const hostFallback = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class("page")
    .children(
      h.p
        .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
        .children("Loading"),
      h.p.class("m-0 text-sm text-ink-3").children("Opening this tool from the local shell."),
    )

const hostFor = <Msg>(h: Html.H<Msg>, tool: CatalogTool, staged: ToolPageProps<Msg>["staged"]) => {
  switch (tool.kind) {
    case "compute":
      return computeHostFor(tool.slug)(h, {
        key: tool.slug,
        fallback: () => hostFallback(h),
      })
    case "legacy":
    case "job":
      // The legacy workbench stays behind LegacyHost; job and workspace pages
      // are handled before this switch.
      return LegacyHost(h, {
        slug: tool.slug,
        engineId: tool.engineId,
        archetype: tool.archetype,
        inputMode: tool.inputMode,
        timeoutMs: TOOL_TIMEOUT_MS,
        staged,
      })
    default:
      return LegacyHost(h, {
        slug: tool.slug,
        engineId: tool.engineId,
        archetype: tool.archetype,
        inputMode: tool.inputMode,
        timeoutMs: TOOL_TIMEOUT_MS,
        staged,
      })
  }
}

const statusFor = (
  tool: CatalogTool,
  staged: ToolPageProps<unknown>["staged"],
): { label: string; tone: "idle" | "run" | "done" | "warn" } => {
  if (tool.kind === "compute") return { label: "Updated", tone: "done" }
  if (inputModeUsesFiles(tool.inputMode)) {
    return staged.length === 0
      ? { label: "Add files to start", tone: "idle" }
      : {
          label: `${staged.length} ${staged.length === 1 ? "file" : "files"} staged · ready to run`,
          tone: "done",
        }
  }
  if (inputModeUsesText(tool.inputMode)) {
    return { label: "Updates as you type", tone: "idle" }
  }
  return { label: "Ready", tone: "idle" }
}

const howTo = (tool: CatalogTool): ReadonlyArray<string> => [
  `Open ${tool.name} from this page. The tool loads in the same tab; nothing is sent anywhere.`,
  inputModeUsesFiles(tool.inputMode)
    ? "Choose files, or drop them anywhere on the page, then run the one primary action."
    : inputModeUsesText(tool.inputMode)
      ? "Paste or type into the input; the result updates as you change the text or options."
      : "Adjust the fields and read the result; there is no upload step and no run button.",
  "Copy or download the result. If you want it later, save it to the Desk, which stays on this device.",
]

const belowFold = <Msg>(
  h: Html.H<Msg>,
  tool: CatalogTool,
  category: ReturnType<typeof getCategory>,
  related: ReadonlyArray<CatalogTool>,
  recipes: ReadonlyArray<RecipeSearchEntry>,
) => {
  return h.div
    .class("mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-4 pb-16 pt-8 sm:px-6")
    .children(
      h.section
        .attr("aria-labelledby", "about-this-tool")
        .children(
          h.h2
            .id("about-this-tool")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children(`About ${tool.name}`),
          h.p
            .class("mt-2 max-w-[76ch] text-sm leading-relaxed text-ink-2")
            .children(tool.description),
          h.p
            .class("max-w-[76ch] text-sm leading-relaxed text-ink-3")
            .children(
              category === undefined
                ? "It runs entirely in this browser."
                : `${tool.name} lives under ${category.name}. ${category.tagline}`,
            ),
        ),
      h.section
        .attr("aria-labelledby", "how-to-use")
        .children(
          h.h2
            .id("how-to-use")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("How to use it"),
          h.ol
            .class("mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-ink-2")
            .children(...howTo(tool).map((step, index) => h.li.key(String(index)).children(step))),
        ),
      h.section
        .attr("aria-labelledby", "questions")
        .children(
          h.h2
            .id("questions")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("A question people ask"),
          h.details
            .class("faq-item mt-3 rounded-[var(--radius-field)] border border-hairline bg-card")
            .children(
              h.summary
                .class("min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-ink")
                .children(tool.faq.question),
              h.p
                .class("m-0 px-4 pb-4 text-sm leading-relaxed text-ink-2")
                .children(tool.faq.answer),
            ),
        ),
      h.section
        .attr("aria-labelledby", "related-tools")
        .children(
          h.h2
            .id("related-tools")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("Related tools"),
          related.length === 0
            ? h.p.class("mt-2 text-sm text-ink-3").children("No related tools yet.")
            : h.ul
                .class("related-list m-0 mt-3 grid list-none gap-1 p-0 sm:grid-cols-2")
                .children(
                  ...related.map((candidate) =>
                    h.li
                      .key(candidate.slug)
                      .children(
                        h.a
                          .class(
                            "flex min-h-10 items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm text-ink-2 no-underline transition-colors hover:border-hairline hover:bg-surface hover:text-ink",
                          )
                          .attr("href", toolHref(candidate.slug))
                          .children(
                            h.span.class("min-w-0 truncate").children(candidate.name),
                            h.span.class("shrink-0 text-ink-4").children("→"),
                          ),
                      ),
                  ),
                ),
        ),
      recipes.length === 0
        ? h.span.class("hidden")
        : ToolRecipesLazy(h, {
            props: { slug: tool.slug, recipes },
            fallback: () => h.span.class("hidden"),
          }),
      h.section
        .class(
          "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card-2 p-5",
        )
        .attr("aria-labelledby", "offline-note")
        .children(
          h.h2
            .id("offline-note")
            .class("m-0 flex items-center gap-2 text-base font-semibold text-ink")
            .children(Icon(h, "shield", "size-4"), "Works offline"),
          h.p
            .class("m-0 max-w-[76ch] text-sm leading-relaxed text-ink-2")
            .children(
              "The shell caches this page and its tool chunk after the first visit. With the network off, the same local code still runs. There is no server round-trip in the normal path.",
            ),
          h.a
            .class("text-sm font-medium text-accent no-underline hover:underline")
            .attr("href", "/privacy")
            .children("How the local-only rule is enforced"),
        ),
    )
}

/** One tool page: header, the host, the one status line, then below-the-fold copy. */
export const ToolPage = <Msg>(h: Html.H<Msg>, props: ToolPageProps<Msg>) => {
  const tool = getTool(props.slug)
  if (tool === undefined) return NotFoundPage(h)

  const status = statusFor(tool, props.staged)
  const category = getCategory(tool.category)
  const related = relatedTools(tool.slug)
  const compute = tool.kind === "compute"
  const job = tool.kind === "job" && tool.impl !== "legacy"
  const workspace = tool.kind === "workspace" && tool.impl !== "legacy"

  if (job) {
    return h.div.class("tool-page").children(
      jobHostFor(tool.slug)(h, {
        key: tool.slug,
        props: {
          slug: tool.slug,
          favorite: props.favorite,
          staged: props.staged,
          chain: props.chain === undefined ? [] : [...props.chain],
        },
        fallback: () => hostFallback(h),
      }),
      belowFold(h, tool, category, related, props.recipes ?? []),
    )
  }

  if (workspace) {
    return h.div.class("tool-page").children(
      workspaceHostFor(tool.slug)(h, {
        key: tool.slug,
        props: {
          slug: tool.slug,
          favorite: props.favorite,
          staged: props.staged,
        },
        fallback: () => hostFallback(h),
      }),
      belowFold(h, tool, category, related, props.recipes ?? []),
    )
  }

  return h.div.class("tool-page").children(
    ToolHeader(h, {
      tool,
      favorite: props.favorite,
      statusLabel: status.label,
      actions: props.actions,
      chain: props.chain,
    }),
    compute
      ? hostFor(h, tool, props.staged)
      : h.div
          .class("tool-workspace mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6")
          .attr("data-testid", "tool-workspace")
          .children(hostFor(h, tool, props.staged)),
    compute ? null : StatusLine(h, { label: status.label, tone: status.tone }),
    belowFold(h, tool, category, related, props.recipes ?? []),
  )
}

export { preloadLegacyHost }
