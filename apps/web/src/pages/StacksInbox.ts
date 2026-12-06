import { Command, Router, Subscription, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Stream } from "effect"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Icon } from "../Icon.ts"
import { Button, EmptyState, PageHeader } from "../ui/index.ts"
import { stackSnapshots } from "../stacks/stackSubscription.ts"
import {
  countsOf,
  formatAge,
  formatBytes,
  isActiveStack,
  percentOf,
  sourceIcon,
  StackView,
  totalInBytes,
  totalOutBytes,
  type StackView as Stack,
} from "../stacks/stackView.ts"

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000

const Model = Schema.Struct({
  ready: Schema.Boolean,
  stacks: Schema.Array(StackView),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Snapshot: {
    ready: Schema.Boolean,
    stacks: Schema.Array(StackView),
  },
  Opened: { stackId: Schema.String },
  OpenTool: {},
})
type Message = typeof Message.Type

const ordered = (stacks: ReadonlyArray<Stack>): ReadonlyArray<Stack> => {
  const now = Date.now()
  return [...stacks]
    .filter((stack) => stack.settledAt === undefined || now - stack.settledAt < RETENTION_MS)
    .toSorted((left, right) => {
      const active = Number(isActiveStack(right)) - Number(isActiveStack(left))
      if (active !== 0) return active
      return (right.settledAt ?? right.createdAt) - (left.settledAt ?? left.createdAt)
    })
}

const StackRow = (h: Html.H<Message>, stack: Stack) => {
  const counts = countsOf(stack)
  const percent = percentOf(stack)
  const inBytes = totalInBytes(stack)
  const outBytes = totalOutBytes(stack)
  return h.li
    .key(stack.id)
    .class(
      "grid gap-3 rounded-[var(--radius-field)] border border-hairline bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center",
    )
    .attr("data-testid", "stack-inbox-row")
    .attr("data-stack-id", stack.id)
    .children(
      h.div.class("flex min-w-0 items-start gap-3").children(
        h.span
          .class("mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-surface text-ink-2")
          .attr("aria-hidden", "true")
          .children(Icon(h, sourceIcon(stack.source), "size-4")),
        h.div.class("grid min-w-0 gap-1").children(
          h.p.class("m-0 truncate text-sm font-medium text-ink").children(stack.name),
          h.p
            .class("m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3")
            .children(
              h.span.children(stack.source.label),
              h.span.attr("aria-hidden", "true").children("·"),
              h.span.children(
                stack.status === "running"
                  ? `${counts.processed}/${counts.total} done`
                  : stack.status === "paused"
                    ? `Paused · ${counts.processed}/${counts.total}`
                    : `${counts.done} done${counts.failed > 0 ? ` · ${counts.failed} failed` : ""}`,
              ),
              h.span.attr("aria-hidden", "true").children("·"),
              h.span.children(`${formatBytes(inBytes)} → ${formatBytes(outBytes)}`),
              h.span.attr("aria-hidden", "true").children("·"),
              h.span.children(formatAge(stack.createdAt)),
            ),
          isActiveStack(stack)
            ? h.div
                .class("mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2")
                .children(
                  h.div
                    .class("h-full rounded-full bg-accent")
                    .attr("style", `width:${percent}%`),
                )
            : null,
        ),
      ),
      Button(h, {
        variant: "secondary",
        size: "sm",
        shape: "compact",
        onPress: Message.Opened({ stackId: stack.id }),
      })
        .attr("data-testid", "stack-inbox-open")
        .children("Open"),
    )
}

export const StacksInboxView = Html.component({
  name: "StacksInbox",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: () => ({ ready: false, stacks: [] }),
  update: ($, message) => {
    switch (message._tag) {
      case "Snapshot":
        return { ready: message.ready, stacks: [...message.stacks] }
      case "Opened":
        return $.run(
          Router.Push.make({
            route: AppRoute.StackDetail({ params: { id: message.stackId } }),
          }).pipe(Command.asNoop),
        )
      case "OpenTool":
        return $.run(
          Router.Push.make({ route: AppRoute.AllTools() }).pipe(Command.asNoop),
        )
      default:
        return $.model
    }
  },
  subscriptions: () => [
    Subscription.make("stacks-inbox", 0, () =>
      stackSnapshots.pipe(
        Stream.map((snapshot) =>
          Message.Snapshot({ ready: snapshot.ready, stacks: [...snapshot.stacks] }),
        ),
      ),
    ),
  ],
  view: (h, model) => {
    const stacks = ordered(model.stacks)
    return h.div
      .class("page stack-inbox")
      .attr("data-testid", "stacks-inbox")
      .children(
        PageHeader(h, {
          eyebrow: "Your files",
          title: "Stacks",
          description:
            "Background runs of one tool or recipe over many files. They keep going while you work elsewhere and stay on this device until cleared.",
        }),
        stacks.length === 0
          ? EmptyState(h, {
              variant: model.ready ? "dashed" : "plain",
              className: "mt-6",
              title: model.ready ? "No stacks yet" : "Opening your stacks…",
              description: model.ready
                ? "Stage two or more files on any file tool, or run a recipe on many inputs. The stack appears here and in the tray."
                : undefined,
              actions:
                model.ready
                  ? Button(h, { variant: "secondary", size: "md", onPress: Message.OpenTool() }).children(
                      "Browse tools",
                    )
                  : undefined,
            })
          : h.ul
              .class("m-0 mt-5 flex list-none flex-col gap-2 p-0")
              .children(...stacks.map((stack) => StackRow(h, stack))),
      )
  },
})

export const StacksInbox = StacksInboxView
