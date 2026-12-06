import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  TOOL_TIMEOUT_MS,
  type EngineId,
  type ToolArchetype,
  type ToolInputMode,
} from "@liteutils/domain"

const ToolPageFrameLazy = Component.lazy("ToolPageFrame", () =>
  import("../ToolPageFrame.ts").then((module) => module.ToolPageFrame),
)

const LegacyChainBarLazy = Component.lazy("LegacyChainBar", () =>
  import("../flow/LegacyChainBar.ts").then((module) => module.LegacyChainBar),
)

/** Warm the frozen workbench and its chain bar before hydration. */
export const preloadLegacyHost = (): Promise<void> =>
  Promise.all([ToolPageFrameLazy.preload(), LegacyChainBarLazy.preload()]).then(() => undefined)

export interface LegacyHostProps {
  readonly slug: string
  readonly engineId: EngineId
  readonly archetype: ToolArchetype
  readonly inputMode: ToolInputMode
  readonly timeoutMs?: number | undefined
  readonly staged: ReadonlyArray<{
    readonly id: string
    readonly name: string
    readonly size: number
  }>
}

const fallback = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class("page")
    .children(
      h.p
        .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
        .children("Loading"),
      h.p.class("m-0 text-sm text-ink-3").children("Opening this tool from the local shell."),
    )

/**
 * The Phase 3.2 host: the frozen pre-ADR-0009 workbench, mounted through a
 * lazy chunk. Later phases replace this branch with ComputeHost, JobHost and
 * WorkspaceHost; until then every tool page keeps its current behaviour.
 */
export const LegacyHost = <Msg>(h: Html.H<Msg>, props: LegacyHostProps) =>
  h.div.class("flex flex-col gap-4").children(
    ToolPageFrameLazy(h, {
      key: props.slug,
      props: {
        slug: props.slug,
        engineId: props.engineId,
        archetype: props.archetype,
        inputMode: props.inputMode,
        timeoutMs: props.timeoutMs ?? TOOL_TIMEOUT_MS,
        staged: props.staged,
      },
      fallback: () => fallback(h),
    }),
    LegacyChainBarLazy(h, {
      key: `${props.slug}-chain`,
      props: { slug: props.slug },
      fallback: () => h.span.class("hidden"),
    }),
  )
