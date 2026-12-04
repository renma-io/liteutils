import { Context, Effect, Layer } from "effect"
import { ClipboardPermissionError } from "@liteutils/domain"

export interface ClipboardServiceApi {
  readonly copyText: (text: string) => Effect.Effect<void, ClipboardPermissionError>
  readonly copyBlob: (blob: Blob) => Effect.Effect<void, ClipboardPermissionError>
  readonly readText: Effect.Effect<string, ClipboardPermissionError>
}

export class ClipboardService extends Context.Service<ClipboardService, ClipboardServiceApi>()(
  "@liteutils/ClipboardService",
) {}

const permissionError = (operation: "read" | "write", cause: unknown): ClipboardPermissionError =>
  new ClipboardPermissionError({
    operation,
    reason: cause instanceof Error ? cause.message : String(cause),
  })

export const layer: Layer.Layer<ClipboardService> = Layer.effect(
  ClipboardService,
  Effect.sync(() =>
    ClipboardService.of({
      copyText: (text) =>
        Effect.tryPromise({
          try: () => {
            if (navigator.clipboard === undefined) {
              throw new Error("navigator.clipboard is unavailable")
            }
            return navigator.clipboard.writeText(text)
          },
          catch: (cause) => permissionError("write", cause),
        }),
      copyBlob: (blob) =>
        Effect.tryPromise({
          try: () => {
            if (navigator.clipboard === undefined) {
              throw new Error("navigator.clipboard is unavailable")
            }
            return navigator.clipboard.write([
              new ClipboardItem({ [blob.type || "application/octet-stream"]: blob }),
            ])
          },
          catch: (cause) => permissionError("write", cause),
        }),
      readText: Effect.tryPromise({
        try: () => {
          if (navigator.clipboard === undefined) {
            throw new Error("navigator.clipboard is unavailable")
          }
          return navigator.clipboard.readText()
        },
        catch: (cause) => permissionError("read", cause),
      }),
    }),
  ),
)

const unavailable = (operation: "read" | "write") =>
  new ClipboardPermissionError({
    operation,
    reason: "Clipboard access is unavailable on this host.",
  })

export const staticLayer: Layer.Layer<ClipboardService> = Layer.succeed(ClipboardService, {
  copyText: () => Effect.fail(unavailable("write")),
  copyBlob: () => Effect.fail(unavailable("write")),
  readText: Effect.fail(unavailable("read")),
})
