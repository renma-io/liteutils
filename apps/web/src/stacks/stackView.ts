import { Schema } from "effect"
import type { IconName } from "@liteutils/toolkit"
import type { StackRecord } from "@liteutils/machines"
import { getTool } from "@liteutils/tools-catalog"

/** The small, serializable shape the tray, inbox and detail pages render. */
export const StackOutputView = Schema.Struct({
  path: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
})
export type StackOutputView = typeof StackOutputView.Type

export const StackItemView = Schema.Struct({
  id: Schema.String,
  path: Schema.String,
  size: Schema.Finite,
  status: Schema.Literals([
    "queued",
    "running",
    "done",
    "failed",
    "interrupted",
    "skipped",
    "cancelled",
  ]),
  step: Schema.Finite,
  pct: Schema.Finite,
  error: Schema.optional(Schema.String),
  outputs: Schema.Array(StackOutputView),
})
export type StackItemView = typeof StackItemView.Type

export const StackSourceView = Schema.Struct({
  type: Schema.Literals(["tool", "recipe"]),
  label: Schema.String,
  slug: Schema.optional(Schema.String),
  icon: Schema.String,
})
export type StackSourceView = typeof StackSourceView.Type

export const StackView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  source: StackSourceView,
  delivery: Schema.Struct({
    naming: Schema.String,
    deliver: Schema.Literals(["auto", "zip", "files", "desk", "folder"]),
  }),
  fanIn: Schema.Literals(["stop", "skip-failed"]),
  status: Schema.Literals(["running", "paused", "done", "cancelled"]),
  createdAt: Schema.Finite,
  settledAt: Schema.optional(Schema.Finite),
  items: Schema.Array(StackItemView),
  combined: Schema.optional(StackItemView),
  /** A recipe whose first `all` step waits for every input before it runs. */
  hasTail: Schema.Boolean,
})
export type StackView = typeof StackView.Type

const iconOf = (value: string | undefined): string => value ?? "layers"

/** Project a persisted record into the view schema, resolving a readable source. */
export const toStackView = (record: StackRecord): StackView => {
  const source: StackSourceView =
    record.source.type === "tool"
      ? {
          type: "tool",
          label: getTool(record.source.step.tool)?.name ?? record.source.step.tool,
          slug: record.source.step.tool,
          icon: iconOf(getTool(record.source.step.tool)?.icon),
        }
      : {
          type: "recipe",
          label: record.source.recipe.name,
          slug: record.source.recipe.builtinSlug ?? record.source.recipe.id,
          icon: "layers",
        }
  return {
    id: record.id,
    name: record.name,
    source,
    delivery: record.delivery,
    fanIn: record.fanIn,
    status: record.status,
    createdAt: record.createdAt,
    ...(record.settledAt === undefined ? {} : { settledAt: record.settledAt }),
    items: record.items,
    ...(record.combined === undefined ? {} : { combined: record.combined }),
    hasTail:
      record.source.type === "recipe" &&
      record.source.recipe.steps.some((step) => step.mode === "all"),
  }
}

export const isTerminal = (status: StackItemView["status"]): boolean =>
  status === "done" ||
  status === "failed" ||
  status === "interrupted" ||
  status === "skipped" ||
  status === "cancelled"

export const isRetryable = (status: StackItemView["status"]): boolean =>
  status === "failed" || status === "interrupted" || status === "skipped"

export const isRunning = (status: StackItemView["status"]): boolean =>
  status === "queued" || status === "running"

export const isActiveStack = (stack: StackView): boolean =>
  stack.status === "running" || stack.status === "paused"

export const isFailed = (status: StackItemView["status"]): boolean =>
  status === "failed" || status === "interrupted"

export interface StackCounts {
  readonly total: number
  readonly done: number
  readonly failed: number
  readonly running: number
  readonly remaining: number
  readonly processed: number
}

export const countsOf = (stack: StackView): StackCounts => {
  const total = stack.items.length
  const done = stack.items.filter((item) => item.status === "done").length
  const failed = stack.items.filter((item) => isFailed(item.status)).length
  const running = stack.items.filter((item) => isRunning(item.status)).length
  const remaining = stack.items.filter((item) => !isTerminal(item.status)).length
  return {
    total,
    done,
    failed,
    running,
    remaining,
    processed: total - remaining,
  }
}

export const percentOf = (stack: StackView): number => {
  const counts = countsOf(stack)
  return counts.total === 0 ? 0 : Math.round((counts.processed / counts.total) * 100)
}

export const totalInBytes = (stack: StackView): number =>
  stack.items.reduce((total, item) => total + item.size, 0)

export const outputBytes = (item: StackItemView): number =>
  item.outputs.reduce((total, output) => total + output.size, 0)

export const totalOutBytes = (stack: StackView): number => {
  const perItem = stack.items.reduce((total, item) => total + outputBytes(item), 0)
  return perItem + (stack.combined === undefined ? 0 : outputBytes(stack.combined))
}

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export const formatDuration = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.round(milliseconds / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}

export const formatAge = (at: number): string => {
  const age = Math.max(0, Date.now() - at)
  if (age < 60_000) return "just now"
  if (age < 3_600_000) return `${Math.floor(age / 60_000)}m ago`
  if (age < 86_400_000) return `${Math.floor(age / 3_600_000)}h ago`
  return `${Math.floor(age / 86_400_000)}d ago`
}

export const statusLabel = (status: StackView["status"]): string => {
  switch (status) {
    case "running":
      return "Running"
    case "paused":
      return "Paused"
    case "done":
      return "Done"
    case "cancelled":
      return "Cancelled"
  }
}

export const itemStatusLabel = (status: StackItemView["status"]): string => {
  switch (status) {
    case "queued":
      return "Queued"
    case "running":
      return "Running"
    case "done":
      return "Done"
    case "failed":
      return "Failed"
    case "interrupted":
      return "Interrupted"
    case "skipped":
      return "Skipped"
    case "cancelled":
      return "Cancelled"
  }
}

export const sourceIcon = (source: StackSourceView): IconName => source.icon as IconName
