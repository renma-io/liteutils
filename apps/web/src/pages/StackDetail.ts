import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Effect, Stream } from "effect"
import { Html } from "effect/ui/html"
import { Dialog, Popover, Progress, ToggleGroup } from "effect/ui/kit"
import { FileBlockView } from "../blocks/file.ts"
import { StackAdmin } from "../commands/StackQueue.ts"
import { AppRoute } from "../routes.ts"
import { Icon } from "../Icon.ts"
import { Badge, Button, buttonClassName, EmptyState, PageHeader } from "../ui/index.ts"
import { StackRuntime } from "../stacks/stackRuntime.ts"
import { stackSnapshots } from "../stacks/stackSubscription.ts"
import {
  countsOf,
  formatBytes,
  formatDuration,
  isFailed,
  isRetryable,
  isRunning,
  isTerminal,
  itemStatusLabel,
  outputBytes,
  percentOf,
  sourceIcon,
  StackView,
  statusLabel,
  totalInBytes,
  totalOutBytes,
  type StackItemView,
  type StackOutputView,
  type StackView as Stack,
} from "../stacks/stackView.ts"

const Filter = Schema.Literals(["all", "failed", "done", "running"])
type Filter = typeof Filter.Type

const Preview = Schema.Struct({
  name: Schema.String,
  mime: Schema.String,
  url: Schema.String,
  data: Schema.Unknown,
})
type Preview = typeof Preview.Type

const DownloadResult = Schema.Struct({ ok: Schema.Boolean, message: Schema.String })
type DownloadResult = typeof DownloadResult.Type

const DeliveryMode = Schema.Literals(["auto", "zip", "files", "desk", "folder"])
type DeliveryMode = typeof DeliveryMode.Type

const DeliveryResult = Schema.Struct({
  ok: Schema.Boolean,
  cancelled: Schema.Boolean,
  mode: Schema.Literals(["zip", "files", "desk", "folder"]),
  files: Schema.Finite,
  message: Schema.String,
})
type DeliveryResult = typeof DeliveryResult.Type

const PreviewResult = Schema.Struct({ preview: Schema.NullOr(Preview) })
type PreviewResult = typeof PreviewResult.Type

const Model = Schema.Struct({
  ready: Schema.Boolean,
  stack: Schema.NullOr(StackView),
  missing: Schema.Boolean,
  filter: Filter,
  preview: Schema.NullOr(Preview),
  notice: Schema.NullOr(Schema.String),
  busy: Schema.Boolean,
  deliveryOpen: Schema.Boolean,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Snapshot: {
    ready: Schema.Boolean,
    stacks: Schema.Array(StackView),
  },
  FilterChanged: { filter: Filter },
  Pause: {},
  Resume: {},
  Cancel: {},
  RetryItem: { itemId: Schema.String },
  RetryFailed: {},
  ContinueWithout: {},
  PreviewOutput: { itemId: Schema.String, path: Schema.String },
  PreviewOpened: { preview: Preview },
  PreviewClosed: {},
  DownloadOutput: { itemId: Schema.String, path: Schema.String },
  DeliveryMenuOpened: {},
  DeliveryMenuClosed: {},
  Deliver: { mode: DeliveryMode },
  Delivered: { result: DeliveryResult },
  Noticed: { message: Schema.String },
  Back: {},
})
type Message = typeof Message.Type

const fileNameOf = (path: string): string => path.split("/").at(-1) ?? path

const download = (file: File): void => {
  if (typeof document === "undefined") return
  const url = URL.createObjectURL(file)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = file.name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const ReleasePreview = Command.make(
  "ReleaseStackPreview",
  { args: { url: Schema.String } },
  ({ url }) =>
    Effect.sync(() => {
      if (typeof URL !== "undefined") URL.revokeObjectURL(url)
      return Component.noop
    }),
)

class StackPreviewOutput extends Command.Service<StackPreviewOutput>()(
  "@liteutils/web/StackPreviewOutput",
  {
    args: {
      stackId: Schema.String,
      itemId: Schema.String,
      path: Schema.String,
    },
    success: PreviewResult,
  },
) {
  static readonly layer = StackPreviewOutput.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      return ({ stackId, itemId, path }) =>
        runtime.store.readOutput(stackId, itemId, path).pipe(
          Effect.map((file): PreviewResult => {
            if (file === null || typeof URL === "undefined") return { preview: null }
            return {
              preview: {
                name: file.name.length > 0 ? file.name : fileNameOf(path),
                mime: file.type.length > 0 ? file.type : "application/octet-stream",
                url: URL.createObjectURL(file),
                data: file,
              },
            }
          }),
          Effect.catchCause(() => Effect.succeed<PreviewResult>({ preview: null })),
        )
    }),
  )
}

class StackDownloadOutput extends Command.Service<StackDownloadOutput>()(
  "@liteutils/web/StackDownloadOutput",
  {
    args: {
      stackId: Schema.String,
      itemId: Schema.String,
      path: Schema.String,
    },
    success: DownloadResult,
  },
) {
  static readonly layer = StackDownloadOutput.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      return ({ stackId, itemId, path }) =>
        runtime.store.readOutput(stackId, itemId, path).pipe(
          Effect.map((file): DownloadResult => {
            if (file === null) {
              return { ok: false, message: "That output is no longer on this device." }
            }
            download(new File([file], file.name.length > 0 ? file.name : fileNameOf(path), { type: file.type }))
            return { ok: true, message: `Downloaded ${fileNameOf(path)}.` }
          }),
          Effect.catchCause(() =>
            Effect.succeed<DownloadResult>({
              ok: false,
              message: "That output could not be read.",
            }),
          ),
        )
    }),
  )
}

class StackDeliver extends Command.Service<StackDeliver>()("@liteutils/web/StackDeliver", {
  args: {
    stack: StackView,
    mode: DeliveryMode,
  },
  success: DeliveryResult,
}) {
  static readonly layer = StackDeliver.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      const services = yield* Effect.context()
      return ({ stack, mode }) =>
        Effect.promise(async () => {
          // The ZIP writer and fflate live outside the page chunk. The
          // pickers are feature-detected inside the delivery module.
          const { deliverStack } = await import("../stacks/deliver.ts")
          return deliverStack(stack, mode, {
            readOutput: (itemId, outputPath) =>
              Effect.runPromiseWith(services)(
                runtime.store.readOutput(stack.id, itemId, outputPath),
              ),
          })
        }).pipe(
          Effect.catchCause(() =>
            Effect.succeed<DeliveryResult>({
              ok: false,
              cancelled: false,
              mode: mode === "auto" ? "zip" : mode,
              files: 0,
              message: "The files could not be delivered. Download a single output instead.",
            }),
          ),
        )
    }),
  )
}

const FILTERS: ReadonlyArray<{ readonly value: Filter; readonly label: string }> = [
  { value: "all", label: "All" },
  { value: "failed", label: "Failed" },
  { value: "done", label: "Done" },
  { value: "running", label: "Running" },
]

const DELIVERY_ACTIONS: ReadonlyArray<{
  readonly mode: Exclude<DeliveryMode, "auto">
  readonly label: string
  readonly hint: string
  readonly testId: string
}> = [
  { mode: "zip", label: "Download ZIP", hint: "One archive, folders kept", testId: "stack-deliver-zip" },
  {
    mode: "files",
    label: "Download separate files",
    hint: "One download per output",
    testId: "stack-deliver-files",
  },
  { mode: "desk", label: "Save to Desk", hint: "Keep them on this device", testId: "stack-deliver-desk" },
  {
    mode: "folder",
    label: "Save to folder",
    hint: "Chromium; falls back to ZIP",
    testId: "stack-deliver-folder",
  },
]

const matchesFilter = (filter: Filter, item: StackItemView): boolean => {
  switch (filter) {
    case "all":
      return true
    case "failed":
      return isFailed(item.status)
    case "done":
      return item.status === "done"
    case "running":
      return isRunning(item.status)
  }
}

const statusTone = (status: Stack["status"]): "success" | "warning" | "danger" | "accent" => {
  switch (status) {
    case "running":
      return "accent"
    case "paused":
      return "warning"
    case "done":
      return "success"
    case "cancelled":
      return "danger"
  }
}

const itemTone = (status: StackItemView["status"]): "neutral" | "accent" | "success" | "warning" | "danger" => {
  switch (status) {
    case "queued":
      return "neutral"
    case "running":
      return "accent"
    case "done":
      return "success"
    case "failed":
    case "interrupted":
      return "danger"
    case "skipped":
      return "warning"
    case "cancelled":
      return "neutral"
  }
}

const sourceHref = (stack: Stack): string =>
  stack.source.type === "tool" && stack.source.slug !== undefined
    ? AppRoute.Tool.href({ params: { slug: stack.source.slug } })
    : AppRoute.Recipes.href()

const OutputRow = (
  h: Html.H<Message>,
  item: StackItemView,
  output: StackOutputView,
  model: Model,
) =>
  h.div
    .key(`${item.id}:${output.path}`)
    .class("flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-card-2 px-2.5 py-1.5")
    .children(
      h.div.class("flex min-w-0 items-center gap-2").children(
        h.span.class("text-ink-3").children(Icon(h, "file", "size-3.5")),
        h.span
          .class("min-w-0 truncate font-mono text-[11px] text-ink-2")
          .children(output.path),
        h.span.class("shrink-0 font-mono text-[10px] text-ink-3").children(formatBytes(output.size)),
      ),
      h.div.class("flex shrink-0 items-center gap-1").children(
        Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          props: { disabled: model.busy },
          onPress: Message.PreviewOutput({ itemId: item.id, path: output.path }),
        })
          .attr("data-testid", "stack-output-preview")
          .children("Preview"),
        Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          props: { disabled: model.busy },
          onPress: Message.DownloadOutput({ itemId: item.id, path: output.path }),
        })
          .attr("data-testid", "stack-output-download")
          .children("Download"),
      ),
    )

const ItemRow = (
  h: Html.H<Message>,
  item: StackItemView,
  model: Model,
  combined = false,
) => {
  const outBytes = outputBytes(item)
  const percent = Math.max(0, Math.min(100, Math.round(item.pct)))
  return h.li
    .key(item.id)
    .class(
      combined
        ? "grid gap-2 rounded-[var(--radius-field)] border border-accent/30 bg-accent-soft/50 p-3"
        : "grid gap-2 border-b border-hairline p-3 last:border-b-0",
    )
    .attr("data-testid", combined ? "stack-combined-row" : "stack-item-row")
    .attr("data-item-id", item.id)
    .attr("data-status", item.status)
    .children(
      h.div.class("flex min-w-0 items-start gap-3").children(
        h.span
          .class("mt-0.5 grid size-9 shrink-0 place-items-center rounded-md border border-hairline bg-card text-ink-3")
          .attr("aria-hidden", "true")
          .children(
            Icon(
              h,
              item.outputs.some((output) => output.mime.startsWith("image/"))
                ? "image"
                : combined
                  ? "merge"
                  : "file",
              "size-4",
            ),
          ),
        h.div.class("grid min-w-0 gap-0.5").children(
          h.p.class("m-0 truncate text-sm font-medium text-ink").children(
            combined ? "Combined output" : item.path,
          ),
          h.p
            .class("m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3")
            .children(
              h.span.children(`${formatBytes(item.size)} → ${formatBytes(outBytes)}`),
              h.span.attr("aria-hidden", "true").children("·"),
              h.span.children(
                item.error !== undefined
                  ? item.error
                  : item.status === "running"
                    ? `Step ${item.step + 1} · ${percent}%`
                    : item.status === "done"
                      ? item.outputs.length === 0
                        ? "Finished with no outputs"
                        : `${item.outputs.length} ${item.outputs.length === 1 ? "output" : "outputs"}`
                      : item.status === "queued"
                        ? "Waiting for a worker"
                        : itemStatusLabel(item.status),
              ),
            ),
          item.error !== undefined
            ? h.p
                .class("m-0 mt-0.5 rounded-md bg-bad/5 px-2 py-1 text-xs text-bad")
                .attr("role", "alert")
                .children(item.error)
            : null,
        ),
        Badge(h, {
          tone: itemTone(item.status),
          size: "sm",
          shape: "pill",
          className: "ml-auto shrink-0",
        }).children(itemStatusLabel(item.status)),
        isRetryable(item.status)
          ? Button(h, {
              variant: "quiet",
              size: "sm",
              shape: "compact",
              onPress: Message.RetryItem({ itemId: item.id }),
            })
              .attr("data-testid", "stack-retry-item")
              .children("Retry")
          : null,
      ),
      item.status === "running" ? (
        Progress(h, {
          props: { value: percent, valueText: `${percent}%` },
          view: (progress) =>
            progress
              .root(h.div.class("h-1 overflow-hidden rounded-full bg-surface-2"))
              .children(progress.track(h.div.class("h-full")).children(progress.indicator(h.div.class("h-full rounded-full bg-accent")))),
        })
      ) : null,
      item.outputs.length === 0
        ? null
        : h.div.class("grid gap-1 pl-12").children(
            ...item.outputs.map((output) => OutputRow(h, item, output, model)),
          ),
    )
}

const Summary = (h: Html.H<Message>, stack: Stack) => {
  const counts = countsOf(stack)
  const inBytes = totalInBytes(stack)
  const outBytes = totalOutBytes(stack)
  const saving =
    inBytes > 0 && outBytes > 0 ? Math.round((1 - outBytes / inBytes) * 100) : null
  const elapsed = Math.max(0, (stack.settledAt ?? Date.now()) - stack.createdAt)
  const eta =
    counts.remaining > 0 && counts.processed > 0
      ? (elapsed / counts.processed) * counts.remaining
      : null
  const metric = (label: string, value: string, testId: string) =>
    h.div.class("grid gap-0.5 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2").children(
      h.p
        .class("m-0 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3")
        .children(label),
      h.p.class("m-0 text-sm font-medium text-ink").attr("data-testid", testId).children(value),
    )
  return h.div.class("mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4").children(
    metric(
      "Items",
      `${counts.done} done · ${counts.failed} failed · ${counts.remaining} left`,
      "stack-summary-items",
    ),
    metric(
      "Size",
      `${formatBytes(inBytes)} → ${formatBytes(outBytes)}${
        saving === null ? "" : `, ${saving >= 0 ? "−" : "+"}${Math.abs(saving)}%`
      }`,
      "stack-summary-size",
    ),
    metric(
      "Elapsed",
      stack.status === "paused" ? `${formatDuration(elapsed)} · paused` : formatDuration(elapsed),
      "stack-summary-elapsed",
    ),
    metric(
      "ETA",
      stack.status === "paused"
        ? "Paused"
        : eta === null
          ? stack.status === "running"
            ? "Calculating"
            : "Finished"
          : formatDuration(eta),
      "stack-summary-eta",
    ),
  )
}

export const StackDetailView = Html.component({
  name: "StackDetail",
  props: Schema.Struct({ id: Schema.String }),
  model: Model,
  message: Message,
}).make({
  init: () => ({
    ready: false,
    stack: null,
    missing: false,
    filter: "all",
    preview: null,
    notice: null,
    busy: false,
    deliveryOpen: false,
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "Snapshot": {
        const found = message.stacks.find((stack) => stack.id === $.props.id)
        if (found === undefined) {
          return message.ready
            ? { ...model, ready: true, stack: null, missing: true }
            : { ...model, ready: message.ready }
        }
        return {
          ...model,
          ready: message.ready,
          stack: found,
          missing: false,
        }
      }
      case "FilterChanged":
        return { ...model, filter: message.filter }
      case "Pause":
        return $.run(StackAdmin.make({ action: "pause", stackId: $.props.id }))
      case "Resume":
        return $.run(StackAdmin.make({ action: "resume", stackId: $.props.id }))
      case "Cancel":
        return $.set({ ...model, notice: "Cancelling the running work…" }).run(
          StackAdmin.make({ action: "cancel", stackId: $.props.id }),
        )
      case "RetryItem":
        return $.set({ ...model, notice: "Retrying that file…" }).run(
          StackAdmin.make({ action: "retry-item", stackId: $.props.id, itemId: message.itemId }),
        )
      case "RetryFailed":
        return $.set({ ...model, notice: "Retrying every failed input…" }).run(
          StackAdmin.make({ action: "retry-failed", stackId: $.props.id }),
        )
      case "ContinueWithout":
        return $.set({ ...model, notice: "Continuing without the failed inputs…" }).run(
          StackAdmin.make({ action: "continue-without-failed", stackId: $.props.id }),
        )
      case "PreviewOutput":
        return $.set({ ...model, busy: true }).run(
          StackPreviewOutput.make({
            stackId: $.props.id,
            itemId: message.itemId,
            path: message.path,
          }).pipe(
            Command.map(({ preview }): Message =>
              preview === null
                ? Message.Noticed({ message: "That output is no longer on this device." })
                : Message.PreviewOpened({ preview }),
            ),
          ),
        )
      case "PreviewOpened":
        return { ...model, busy: false, preview: message.preview }
      case "PreviewClosed":
        return model.preview === null
          ? { ...model, busy: false }
          : $.set({ ...model, preview: null, busy: false }).run(
              ReleasePreview.make({ url: model.preview.url }).pipe(Command.asNoop),
            )
      case "DownloadOutput":
        return $.set({ ...model, busy: true }).run(
          StackDownloadOutput.make({
            stackId: $.props.id,
            itemId: message.itemId,
            path: message.path,
          }).pipe(Command.map((result) => Message.Noticed({ message: result.message }))),
        )
      case "DeliveryMenuOpened":
        return { ...model, deliveryOpen: true }
      case "DeliveryMenuClosed":
        return model.deliveryOpen ? { ...model, deliveryOpen: false } : model
      case "Deliver": {
        const stack = model.stack
        if (stack === null) return { ...model, deliveryOpen: false }
        return $.set({ ...model, deliveryOpen: false, busy: true }).run(
          StackDeliver.make({ stack, mode: message.mode }).pipe(
            Command.map((result) => Message.Delivered({ result })),
          ),
        )
      }
      case "Delivered":
        return {
          ...model,
          busy: false,
          notice: message.result.cancelled ? null : message.result.message,
        }
      case "Noticed":
        return { ...model, busy: false, notice: message.message }
      case "Back":
        return $.run(
          Router.Push.make({ route: AppRoute.Stacks() }).pipe(Command.asNoop),
        )
      default:
        return model
    }
  },
  subscriptions: () => [
    Subscription.make("stack-detail", 0, () =>
      stackSnapshots.pipe(
        Stream.map((snapshot) =>
          Message.Snapshot({ ready: snapshot.ready, stacks: [...snapshot.stacks] }),
        ),
      ),
    ),
  ],
  view: (h, model) => {
    const stack = model.stack
    if (stack === null) {
      return h.div.class("page stack-detail").attr("data-testid", "stack-detail").children(
        EmptyState(h, {
          variant: model.ready ? "page" : "plain",
          eyebrow: "Stacks",
          title: model.ready ? "That stack is not here" : "Opening the stack…",
          description: model.ready
            ? "It may have been cleared, or it belongs to another device. Finished stacks stay for seven days."
            : undefined,
          actions: Button(h, {
            variant: "secondary",
            size: "md",
            onPress: Message.Back(),
          }).children("Back to stacks"),
        }),
      )
    }
    const counts = countsOf(stack)
    const percent = percentOf(stack)
    const visible = stack.items.filter((item) => matchesFilter(model.filter, item))
    const filteredCombined =
      stack.combined !== undefined && matchesFilter(model.filter, stack.combined)
        ? stack.combined
        : undefined
    const blocked =
      stack.status === "running" &&
      stack.hasTail &&
      counts.failed > 0 &&
      stack.combined === undefined &&
      stack.items.every((item) => isTerminal(item.status))
    const hasOutputs =
      stack.items.some((item) => item.outputs.length > 0) ||
      (stack.combined?.outputs.length ?? 0) > 0
    const active = stack.status === "running" || stack.status === "paused"
    const preview = model.preview
    return h.div.class("page stack-detail").attr("data-testid", "stack-detail").children(
      h.div.class("flex items-center justify-between gap-3").children(
        h.a
          .class("inline-flex items-center gap-1 text-xs font-medium text-ink-3 no-underline hover:text-ink")
          .attr("href", AppRoute.Stacks.href())
          .attr("data-testid", "stack-back")
          .children(Icon(h, "chevron-right", "size-3.5 rotate-180"), "All stacks"),
        h.span
          .class("font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3")
          .children(`Stack ${stack.id.slice(0, 8)}`),
      ),
      PageHeader(h, {
        eyebrow: "Stack detail",
        title: stack.name,
        className: "mt-3",
        children: h.div.class("flex flex-wrap items-center gap-2").children(
          Badge(h, { tone: statusTone(stack.status), size: "md", shape: "pill" }).children(
            statusLabel(stack.status),
          ),
          h.a
            .class("inline-flex items-center gap-1.5 text-xs font-medium text-ink-3 no-underline hover:text-ink")
            .attr("href", sourceHref(stack))
            .attr("data-testid", "stack-source")
            .children(Icon(h, sourceIcon(stack.source), "size-3.5"), stack.source.label),
        ),
        actions: h.div.class("flex flex-wrap items-center justify-end gap-2").children(
          Popover(h, {
            props: { open: model.deliveryOpen, side: "bottom", align: "end", sideOffset: 6 },
            onEmit: {
              RequestedOpen: () => Message.DeliveryMenuOpened(),
              RequestedClose: () => Message.DeliveryMenuClosed(),
              Settled: () => undefined,
            },
            view: (popover) =>
              h.div(
                popover
                  .trigger({ element: h.button })
                  .class(buttonClassName({ variant: "primary", size: "md" }))
                  .attr("type", "button")
                  .attr("data-testid", "stack-download-all")
                  .disabled(model.busy || !hasOutputs)
                  .children("Download all"),
                popover.portal(h.div)?.children(
                  popover.backdrop(h.div.class("fixed inset-0 bg-ink/5")),
                  popover.positioner(h.div).children(
                    popover.popup(h.div).class("w-64 rounded-[var(--radius-field)] border border-hairline-2 bg-card p-1.5 shadow-pop outline-none").children(
                      popover.title(h.h2)
                        .class("m-0 px-2 pb-1 pt-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3")
                        .children("Download all"),
                      ...DELIVERY_ACTIONS.map((action) =>
                        h.button
                          .key(action.mode)
                          .class("flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm text-ink-2 transition-colors hover:bg-surface hover:text-ink")
                          .attr("type", "button")
                          .attr("data-testid", action.testId)
                          .on("click", Message.Deliver({ mode: action.mode }))
                          .children(
                            h.span.class("font-medium").children(action.label),
                            h.span.class("text-[11px] text-ink-3").children(action.hint),
                          ),
                      ),
                    ),
                  ),
                ),
              ),
          }),
          stack.status === "running"
            ? Button(h, {
                variant: "secondary",
                size: "md",
                onPress: Message.Pause(),
              })
                .attr("data-testid", "stack-pause")
                .children("Pause")
            : stack.status === "paused"
              ? Button(h, {
                  variant: "secondary",
                  size: "md",
                  onPress: Message.Resume(),
                })
                  .attr("data-testid", "stack-resume")
                  .children("Resume")
              : null,
          active
            ? Button(h, {
                variant: "danger",
                size: "md",
                onPress: Message.Cancel(),
              })
                .attr("data-testid", "stack-cancel")
                .children("Cancel")
            : null,
          counts.failed > 0
            ? Button(h, {
                variant: "secondary",
                size: "md",
                onPress: Message.RetryFailed(),
              })
                .attr("data-testid", "stack-retry-failed")
                .children("Retry failed")
            : null,
          counts.failed > 0
            ? Button(h, {
                variant: "secondary",
                size: "md",
                onPress: Message.ContinueWithout(),
              })
                .attr("data-testid", "stack-continue-without")
                .children("Continue without them")
            : null,
        ),
      }),
      Summary(h, stack),
      h.div.class("mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2").children(
        h.div.class("h-full rounded-full bg-accent").attr("style", `width:${percent}%`),
      ),
      blocked
        ? h.div
            .class("mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-field)] border border-warn/30 bg-warn/5 px-3 py-2")
            .attr("data-testid", "stack-blocked")
            .children(
              h.p.class("m-0 text-sm text-ink-2").children(
                `${counts.failed} ${counts.failed === 1 ? "input failed" : "inputs failed"}. The combined step is waiting for your choice.`,
              ),
              h.div.class("flex gap-2").children(
                Button(h, { variant: "secondary", size: "sm", onPress: Message.RetryFailed() }).children(
                  "Retry failed",
                ),
                Button(h, {
                  variant: "quiet",
                  size: "sm",
                  onPress: Message.ContinueWithout(),
                }).children("Continue without them"),
              ),
            )
        : null,
      model.notice === null
        ? null
        : h.p
            .class("m-0 mt-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm text-ink-2")
            .attr("role", "status")
            .attr("data-testid", "stack-notice")
            .children(model.notice),
      h.div.class("mt-5 flex flex-wrap items-center justify-between gap-3").children(
        h.h2.class("m-0 text-base font-semibold text-ink").children("Items"),
        ToggleGroup(h, {
          props: {
            value: [model.filter],
            items: FILTERS.map((filter) => ({ value: filter.value })),
          },
          onEmit: {
            Toggled: ({ value }) => {
              const next = value[0]
              return next !== undefined && Schema.is(Filter)(next)
                ? Message.FilterChanged({ filter: next })
                : undefined
            },
          },
          view: (group) =>
            group.root(h.div.class("flex flex-wrap gap-1.5")).children(
              ...FILTERS.map((filter) =>
                group
                  .item({
                    element: h.button
                      .attr("type", "button")
                      .class(
                        "h-8 rounded-full border border-hairline bg-card px-3 text-xs font-medium text-ink-2 transition-colors hover:border-hairline-2 hover:text-ink aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent",
                      ),
                    value: filter.value,
                  })
                  .attr("data-testid", `stack-filter-${filter.value}`)
                  .children(filter.label),
              ),
            ),
        }),
      ),
      h.div.class("mt-3 overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-card shadow-card").children(
        filteredCombined !== undefined ? ItemRow(h, filteredCombined, model, true) : null,
        visible.length === 0
          ? h.p.class("m-0 p-4 text-sm text-ink-3").children(
              model.filter === "all" ? "No items have reported yet." : "No items in this filter.",
            )
          : h.ul.class("m-0 flex list-none flex-col p-0").children(
              ...visible.map((item) => ItemRow(h, item, model)),
            ),
      ),
      preview === null
        ? null
        : Dialog(h, {
            props: { open: true },
            onEmit: {
              RequestedOpen: () => undefined,
              RequestedClose: () => Message.PreviewClosed(),
              Settled: () => undefined,
            },
            view: (dialog) =>
              dialog.portal(h.div)?.children(
                dialog.backdrop(h.div.class("fixed inset-0 bg-ink/30")),
                dialog.popup(h.div).class(
                  "fixed left-1/2 top-1/2 grid w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-3 overflow-hidden rounded-[var(--radius-card)] border border-hairline-2 bg-card p-3 shadow-pop outline-none",
                ).children(
                  h.div.class("flex items-start justify-between gap-3").children(
                    h.div.class("grid gap-0.5").children(
                      dialog.title(h.h2).class("m-0 text-base font-semibold text-ink").children(
                        preview.name,
                      ),
                      dialog
                        .description(h.p)
                        .class("m-0 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3")
                        .children(preview.mime),
                    ),
                    dialog
                      .close(h.button)
                      .class("text-xs font-medium text-ink-3 underline underline-offset-2 hover:text-ink")
                      .children("Close"),
                  ),
                  h.div.class("max-h-[70vh] overflow-auto").children(
                    FileBlockView(h, {
                      props: {
                        name: preview.name,
                        mime: preview.mime,
                        data: preview.data,
                        url: preview.url,
                      },
                    }),
                  ),
                ),
              ) ?? h.span.class("hidden"),
          }),
    )
  },
})

export const StackDetail = Component.provide(StackDetailView, [
  StackAdmin.layer,
  StackPreviewOutput.layer,
  StackDownloadOutput.layer,
  StackDeliver.layer,
])
