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
  return h.div.class("tool-notes").children(
    h.section
      .attr("aria-labelledby", "about-this-tool")
      .children(
        h.h2.id("about-this-tool").class("tool-section-title").children(`About ${tool.name}`),
        h.p.class("tool-copy").children(tool.description),
        h.p
          .class("tool-copy-muted")
          .children(
            category === undefined
              ? "It runs entirely in this browser."
              : `${tool.name} lives under ${category.name}. ${category.tagline}`,
          ),
      ),
    h.section
      .attr("aria-labelledby", "how-to-use")
      .children(
        h.h2.id("how-to-use").class("tool-section-title").children("How to use it"),
        h.ol
          .class("how-to-list")
          .children(...howTo(tool).map((step, index) => h.li.key(String(index)).children(step))),
      ),
    h.section
      .attr("aria-labelledby", "questions")
      .children(
        h.h2.id("questions").class("tool-section-title").children("A question people ask"),
        h.details
          .class("faq-item")
          .children(
            h.summary.class("faq-summary").children(tool.faq.question),
            h.p.class("faq-answer").children(tool.faq.answer),
          ),
      ),
    h.section
      .attr("aria-labelledby", "related-tools")
      .children(
        h.h2.id("related-tools").class("tool-section-title").children("Related tools"),
        related.length === 0
          ? h.p.class("tool-copy-muted").children("No related tools yet.")
          : h.ul
              .class("related-list")
              .children(
                ...related.map((candidate) =>
                  h.li
                    .key(candidate.slug)
                    .children(
                      h.a
                        .class("related-link")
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
      .class("offline-card")
      .attr("aria-labelledby", "offline-note")
      .children(
        h.h2
          .id("offline-note")
          .class("offline-title")
          .children(Icon(h, "shield", "size-4"), "Works offline"),
        h.p
          .class("tool-copy")
          .children(
            "The shell caches this page and its tool chunk after the first visit. With the network off, the same local code still runs. There is no server round-trip in the normal path.",
          ),
        h.a
          .class("offline-link")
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
