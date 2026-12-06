import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Stream } from "effect"
import { Html } from "effect/ui/html"
import { Popover, Progress } from "effect/ui/kit"
import { StackAdmin } from "../commands/StackQueue.ts"
import { AppRoute } from "../routes.ts"
import { Icon } from "../Icon.ts"
import { Button } from "../ui/index.ts"
import { stackSnapshots } from "../stacks/stackSubscription.ts"
import {
  countsOf,
  formatBytes,
  isActiveStack,
  percentOf,
  StackView,
  totalOutBytes,
  type StackView as Stack,
} from "../stacks/stackView.ts"

const SEEN_KEY = "liteutils-stacks-seen"

const readSeen = (): ReadonlyArray<string> => {
  if (typeof localStorage === "undefined") return []
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    if (raw === null) return []
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}

const writeSeen = (ids: ReadonlyArray<string>): void => {
  if (typeof localStorage === "undefined") return
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set(ids)].slice(-200)))
  } catch {
    // A full or disabled localStorage only means the check reappears later.
  }
}

const Model = Schema.Struct({
  open: Schema.Boolean,
  ready: Schema.Boolean,
  stacks: Schema.Array(StackView),
  activeIds: Schema.Array(Schema.String),
  seen: Schema.Array(Schema.String),
  announcement: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Snapshot: {
    ready: Schema.Boolean,
    stacks: Schema.Array(StackView),
  },
  RequestedOpen: {},
  RequestedClose: {},
  Opened: { stackId: Schema.String },
  Paused: { stackId: Schema.String, paused: Schema.Boolean },
  Cancelled: { stackId: Schema.String },
})
type Message = typeof Message.Type

const unseenOf = (model: Model): ReadonlyArray<Stack> =>
  model.stacks.filter(
    (stack) => isActiveStack(stack) || (stack.settledAt !== undefined && !model.seen.includes(stack.id)),
  )

const labelOf = (stacks: ReadonlyArray<Stack>): string => {
  const active = stacks.filter(isActiveStack)
  if (active.length > 1) {
    const total = stacks.reduce((sum, stack) => sum + countsOf(stack).total, 0)
    const processed = stacks.reduce((sum, stack) => sum + countsOf(stack).processed, 0)
    return `${active.length} stacks · ${total === 0 ? 0 : Math.round((processed / total) * 100)}%`
  }
  const single = active[0] ?? stacks[0]
  if (single === undefined) return ""
  const counts = countsOf(single)
  if (isActiveStack(single)) {
    return `${single.name} · ${counts.processed}/${counts.total}`
  }
  const failed = counts.failed
  if (single.status === "cancelled") return "Stack cancelled"
  return failed > 0
    ? `Stack done: ${counts.done} done, ${failed} failed`
    : `Stack done: ${counts.done} ${counts.done === 1 ? "file" : "files"}`
}

const toneOf = (stacks: ReadonlyArray<Stack>): "run" | "done" | "warn" => {
  if (stacks.some(isActiveStack)) return "run"
  if (stacks.some((stack) => countsOf(stack).failed > 0 || stack.status === "cancelled")) return "warn"
  return "done"
}

const Mark = (h: Html.H<Message>, tone: "run" | "done" | "warn") =>
  tone === "run"
    ? h.span
        .class("size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent")
        .attr("aria-hidden", "true")
    : h.span
        .class(
          tone === "warn"
            ? "grid size-4 shrink-0 place-items-center rounded-full bg-warn/15 font-mono text-[10px] text-warn"
            : "grid size-4 shrink-0 place-items-center rounded-full bg-ok/15 font-mono text-[10px] text-ok",
        )
        .attr("aria-hidden", "true")
        .children(tone === "warn" ? "!" : "✓")

const StackRow = (h: Html.H<Message>, stack: Stack) => {
  const counts = countsOf(stack)
  const percent = percentOf(stack)
  const paused = stack.status === "paused"
  return h.li
    .key(stack.id)
    .class("flex flex-col gap-2 border-b border-hairline py-3 first:pt-0 last:border-b-0 last:pb-0")
    .attr("data-testid", "stack-tray-row")
    .attr("data-stack-id", stack.id)
    .children(
      h.div.class("flex min-w-0 items-start justify-between gap-3").children(
        h.div.class("grid min-w-0 gap-0.5").children(
          h.p.class("m-0 truncate text-sm font-medium text-ink").children(stack.name),
          h.p
            .class("m-0 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3")
            .children(
              `${stack.source.label} · ${counts.done}/${counts.total} done${
                counts.failed > 0 ? ` · ${counts.failed} failed` : ""
              }`,
            ),
        ),
        h.span
          .class("shrink-0 font-mono text-[10px] text-ink-3")
          .children(formatBytes(totalOutBytes(stack))),
      ),
      Progress(h, {
        props: { value: percent, valueText: `${percent}%` },
        view: (progress) =>
          progress
            .root(h.div.class("h-1.5 overflow-hidden rounded-full bg-surface-2"))
            .children(progress.track(h.div.class("h-full")).children(progress.indicator(h.div.class("h-full rounded-full bg-accent")))),
      }),
      h.div.class("flex flex-wrap items-center gap-1.5").children(
        Button(h, {
          variant: "secondary",
          size: "sm",
          shape: "compact",
          onPress: Message.Opened({ stackId: stack.id }),
        })
          .attr("data-testid", "stack-tray-open")
          .children("Open"),
        isActiveStack(stack) || paused
          ? Button(h, {
              variant: "quiet",
              size: "sm",
              shape: "compact",
              onPress: Message.Paused({ stackId: stack.id, paused: !paused }),
            })
              .attr("data-testid", "stack-tray-pause")
              .children(paused ? "Resume" : "Pause")
          : null,
        isActiveStack(stack) || paused
          ? Button(h, {
              variant: "quiet",
              size: "sm",
              shape: "compact",
              onPress: Message.Cancelled({ stackId: stack.id }),
            })
              .attr("data-testid", "stack-tray-cancel")
              .children("Cancel")
          : null,
      ),
    )
}

export const StackTrayView = Html.component({
  name: "StackTray",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: () => ({
    open: false,
    ready: false,
    stacks: [],
    activeIds: [],
    seen: [...readSeen()],
    announcement: null,
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "Snapshot": {
        const nextActive = message.stacks.filter(isActiveStack).map((stack) => stack.id)
        const settledNow = message.stacks.filter(
          (stack) => !isActiveStack(stack) && model.activeIds.includes(stack.id),
        )
        const last = settledNow.at(-1)
        const counts = last === undefined ? undefined : countsOf(last)
        const announcement =
          last === undefined || counts === undefined
            ? null
            : last.status === "cancelled"
              ? "Stack cancelled."
              : counts.failed > 0
                ? `Stack done: ${counts.done} done, ${counts.failed} failed.`
                : `Stack done: ${counts.done} ${counts.done === 1 ? "file" : "files"}.`
        return {
          ...model,
          ready: message.ready,
          stacks: [...message.stacks],
          activeIds: nextActive,
          announcement,
        }
      }
      case "RequestedOpen":
        return { ...model, open: true }
      case "RequestedClose": {
        const ids = model.stacks
          .filter((stack) => !isActiveStack(stack))
          .map((stack) => stack.id)
        const seen = [...new Set([...model.seen, ...ids])]
        writeSeen(seen)
        return { ...model, open: false, seen }
      }
      case "Opened": {
        const seen = [
          ...new Set([...model.seen, ...model.stacks.filter((stack) => !isActiveStack(stack)).map((stack) => stack.id)]),
        ]
        writeSeen(seen)
        return $.set({ ...model, open: false, seen }).run(
          Router.Push.make({
            route: AppRoute.StackDetail({ params: { id: message.stackId } }),
          }).pipe(Command.asNoop),
        )
      }
      case "Paused":
        return $.run(
          StackAdmin.make({
            action: message.paused ? "pause" : "resume",
            stackId: message.stackId,
          }),
        )
      case "Cancelled":
        return $.run(StackAdmin.make({ action: "cancel", stackId: message.stackId }))
      default:
        return model
    }
  },
  subscriptions: () => [
    Subscription.make("stack-tray", 0, () =>
      stackSnapshots.pipe(
        Stream.map((snapshot) =>
          Message.Snapshot({ ready: snapshot.ready, stacks: [...snapshot.stacks] }),
        ),
      ),
    ),
  ],
  view: (h, model) => {
    const visible = unseenOf(model)
    const label = labelOf(visible)
    const tone = toneOf(visible)
    const live = h.p
      .class("sr-only")
      .attr("role", "status")
      .attr("aria-live", "polite")
      .children(model.announcement ?? "")
    if (visible.length === 0) {
      return h.div.attr("data-testid", "stack-tray").attr("hidden", "").children(live)
    }
    return h.div
      .class("fixed bottom-4 right-4 z-[55] sm:bottom-6 sm:right-6")
      .attr("data-testid", "stack-tray")
      .attr("data-tone", tone)
      .children(
        live,
        Popover(h, {
          props: { open: model.open, side: "top", align: "end", sideOffset: 10 },
          onEmit: {
            RequestedOpen: () => Message.RequestedOpen(),
            RequestedClose: () => Message.RequestedClose(),
            Settled: () => undefined,
          },
          view: (popover) =>
            h.div(
              popover
                .trigger({ element: h.button })
                .class(
                  "inline-flex min-h-10 max-w-[min(24rem,calc(100vw-2rem))] items-center gap-2 rounded-full border border-hairline-2 bg-card/95 px-3.5 py-2 text-left text-xs font-medium text-ink shadow-pop backdrop-blur transition-colors hover:bg-surface",
                )
                .attr("type", "button")
                .attr("aria-label", `${label}. Open the stack tray.`)
                .attr("data-testid", "stack-tray-pill")
                .children(
                  Mark(h, tone),
                  h.span.class("min-w-0 truncate").children(label),
                ),
              popover.portal(h.div)?.children(
                popover.backdrop(h.div.class("fixed inset-0 bg-ink/5")),
                popover.positioner(h.div).children(
                  popover.popup(h.div).class(
                    "w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-hairline-2 bg-card p-4 shadow-pop outline-none",
                  ).children(
                    h.div.class("flex items-start justify-between gap-3").children(
                      h.div.class("grid gap-0.5").children(
                        popover.title(h.h2).class("m-0 text-base font-semibold text-ink").children("Stacks"),
                        popover
                          .description(h.p)
                          .class("m-0 text-xs text-ink-3")
                          .children("Running work and results you have not opened yet."),
                      ),
                      popover
                        .close(h.button)
                        .class("text-xs font-medium text-ink-3 underline underline-offset-2 hover:text-ink")
                        .children("Close"),
                    ),
                    h.ul.class("m-0 mt-3 flex list-none flex-col p-0").children(
                      ...visible.map((stack) => StackRow(h, stack)),
                    ),
                    h.a
                      .class(
                        "mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent no-underline hover:underline",
                      )
                      .attr("href", AppRoute.Stacks.href())
                      .children(
                        "All stacks",
                        Icon(h, "arrow-right", "size-3.5"),
                      ),
                  ),
                ),
              ),
            ),
        }),
      )
  },
})

export const StackTray = Component.provide(StackTrayView, [StackAdmin.layer])
