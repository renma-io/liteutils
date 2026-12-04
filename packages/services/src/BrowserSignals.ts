import { Context, Effect, Layer, Stream } from "effect"

export const ConnectivityEvent = {
  ONLINE: "ONLINE",
  OFFLINE: "OFFLINE",
  UPDATE_AVAILABLE: "UPDATE_AVAILABLE",
  UPDATE_ACTIVATED: "UPDATE_ACTIVATED",
} as const

export type ConnectivityEvent =
  | { readonly type: "ONLINE" }
  | { readonly type: "OFFLINE" }
  | { readonly type: "UPDATE_AVAILABLE" }
  | { readonly type: "UPDATE_ACTIVATED" }

export interface BrowserSignalsApi {
  readonly events: Stream.Stream<ConnectivityEvent>
}

export class BrowserSignals extends Context.Service<BrowserSignals, BrowserSignalsApi>()(
  "@liteutils/BrowserSignals",
) {}

const signal = (type: ConnectivityEvent["type"]): ConnectivityEvent => ({ type })

export const layer: Layer.Layer<BrowserSignals> = Layer.effect(
  BrowserSignals,
  Effect.sync(() => {
    const online = Stream.fromEventListener(window, "online").pipe(
      Stream.map(() => signal("ONLINE")),
    )
    const offline = Stream.fromEventListener(window, "offline").pipe(
      Stream.map(() => signal("OFFLINE")),
    )
    const updateAvailable = Stream.fromEventListener(window, "liteutils:update-available").pipe(
      Stream.map(() => signal("UPDATE_AVAILABLE")),
    )
    const controllerChange =
      typeof navigator.serviceWorker === "undefined"
        ? Stream.empty
        : Stream.fromEventListener(navigator.serviceWorker, "controllerchange").pipe(
            Stream.map(() => signal("UPDATE_ACTIVATED")),
          )

    return BrowserSignals.of({
      events: Stream.merge(
        online,
        Stream.merge(offline, Stream.merge(updateAvailable, controllerChange)),
      ),
    })
  }),
)

export const staticLayer: Layer.Layer<BrowserSignals> = Layer.succeed(BrowserSignals, {
  events: Stream.empty,
})
