import { Schema } from "effect"

/**
 * Every failure that crosses a tool boundary is a tagged, schema-backed value.
 * There is deliberately no `unknown` in these error channels: the compiler and
 * the @effect/tsgo diagnostics keep it that way.
 */

export class ArtifactNotFoundError extends Schema.TaggedError<
  ArtifactNotFoundError,
  { readonly brand: unique symbol }
>()("ArtifactNotFoundError", {
  artifactId: Schema.String,
}) {}

export class MemoryQuotaExceededError extends Schema.TaggedError<
  MemoryQuotaExceededError,
  { readonly brand: unique symbol }
>()("MemoryQuotaExceededError", {
  requestedBytes: Schema.Finite,
  retainedBytes: Schema.Finite,
  limitBytes: Schema.Finite,
}) {}

export class UnsupportedFormatError extends Schema.TaggedError<
  UnsupportedFormatError,
  { readonly brand: unique symbol }
>()("UnsupportedFormatError", {
  fileName: Schema.String,
  declaredType: Schema.String,
  detectedType: Schema.optional(Schema.String),
}) {}

export class FileReadError extends Schema.TaggedError<
  FileReadError,
  { readonly brand: unique symbol }
>()("FileReadError", {
  fileName: Schema.String,
  reason: Schema.String,
}) {}

export class WasmLoadError extends Schema.TaggedError<
  WasmLoadError,
  { readonly brand: unique symbol }
>()("WasmLoadError", {
  engineId: Schema.String,
  reason: Schema.String,
}) {}

export class WorkerCrashedError extends Schema.TaggedError<
  WorkerCrashedError,
  { readonly brand: unique symbol }
>()("WorkerCrashedError", {
  engineId: Schema.String,
  reason: Schema.String,
}) {}

export class WorkerTimeoutError extends Schema.TaggedError<
  WorkerTimeoutError,
  { readonly brand: unique symbol }
>()("WorkerTimeoutError", {
  engineId: Schema.String,
  timeoutMs: Schema.Finite,
}) {}

export class StorageUnavailableError extends Schema.TaggedError<
  StorageUnavailableError,
  { readonly brand: unique symbol }
>()("StorageUnavailableError", {
  backend: Schema.String,
  reason: Schema.String,
}) {}

export class SnapshotDecodeError extends Schema.TaggedError<
  SnapshotDecodeError,
  { readonly brand: unique symbol }
>()("SnapshotDecodeError", {
  key: Schema.String,
  reason: Schema.String,
}) {}

export class ClipboardPermissionError extends Schema.TaggedError<
  ClipboardPermissionError,
  { readonly brand: unique symbol }
>()("ClipboardPermissionError", {
  operation: Schema.Literals(["read", "write"]),
  reason: Schema.String,
}) {}

export class ToolNotImplementedError extends Schema.TaggedError<
  ToolNotImplementedError,
  { readonly brand: unique symbol }
>()("ToolNotImplementedError", {
  toolSlug: Schema.String,
  engineId: Schema.String,
}) {}

export class ToolExecutionError extends Schema.TaggedError<
  ToolExecutionError,
  { readonly brand: unique symbol }
>()("ToolExecutionError", {
  toolSlug: Schema.String,
  message: Schema.String,
}) {}

export class CancelledError extends Schema.TaggedError<
  CancelledError,
  { readonly brand: unique symbol }
>()("CancelledError", {
  reason: Schema.String,
}) {}

export const ToolError = Schema.Union([
  ArtifactNotFoundError,
  MemoryQuotaExceededError,
  UnsupportedFormatError,
  FileReadError,
  WasmLoadError,
  WorkerCrashedError,
  WorkerTimeoutError,
  StorageUnavailableError,
  SnapshotDecodeError,
  ClipboardPermissionError,
  ToolNotImplementedError,
  ToolExecutionError,
  CancelledError,
])
export type ToolError = typeof ToolError.Type

export const errorMessage = (error: ToolError): string => {
  switch (error._tag) {
    case "ArtifactNotFoundError":
      return `Artifact ${error.artifactId} is no longer in the workspace.`
    case "MemoryQuotaExceededError":
      return `The workspace would use ${error.requestedBytes} bytes over its ${error.limitBytes} byte budget.`
    case "UnsupportedFormatError":
      return `${error.fileName} is not a supported ${error.declaredType || "file"} format.`
    case "FileReadError":
      return `Could not read ${error.fileName}: ${error.reason}`
    case "WasmLoadError":
      return `The ${error.engineId} engine could not load: ${error.reason}`
    case "WorkerCrashedError":
      return `The ${error.engineId} worker crashed: ${error.reason}`
    case "WorkerTimeoutError":
      return `The ${error.engineId} worker timed out after ${error.timeoutMs} ms.`
    case "StorageUnavailableError":
      return `${error.backend} is unavailable: ${error.reason}`
    case "SnapshotDecodeError":
      return `Could not restore ${error.key}: ${error.reason}`
    case "ClipboardPermissionError":
      return `Clipboard ${error.operation} was blocked: ${error.reason}`
    case "ToolNotImplementedError":
      return `${error.toolSlug} has no ${error.engineId} implementation registered yet.`
    case "ToolExecutionError":
      return `${error.toolSlug}: ${error.message}`
    case "CancelledError":
      return error.reason
    default:
      return "Unknown tool error."
  }
}
