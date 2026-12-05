import { Context, Effect, Layer, Stream } from "effect"

export const ConnectivityEvent = {
  ONLINE: "ONLINE",
  OFFLINE: "OFFLINE",
  UPDATE_AVAILABLE: "UPDATE_AVAILABLE",
  UPDATE_ACTIVATED: "UPDATE_ACTIVATED",
  DISMISS_UPDATE: "DISMISS_UPDATE",
  INSTALL_AVAILABLE: "INSTALL_AVAILABLE",
  INSTALLED: "INSTALLED",
} as const

export type ConnectivityEvent =
  | { readonly type: "ONLINE" }
  | { readonly type: "OFFLINE" }
  | { readonly type: "UPDATE_AVAILABLE" }
  | { readonly type: "UPDATE_ACTIVATED" }
  | { readonly type: "DISMISS_UPDATE" }
  | { readonly type: "INSTALL_AVAILABLE" }
  | { readonly type: "INSTALLED" }

export interface BrowserSignalsApi {
  readonly events: Stream.Stream<ConnectivityEvent>
}

export class BrowserSignals extends Context.Service<BrowserSignals, BrowserSignalsApi>()(
  "@liteutils/BrowserSignals",
) {}

const signal = (type: ConnectivityEvent["type"]): ConnectivityEvent => ({ type })

type LiteutilsWindow = Window & {
  readonly __liteutilsUpdateAvailable?: boolean
  readonly __liteutilsInstallAvailable?: boolean
}

export const layer: Layer.Layer<BrowserSignals> = Layer.effect(
  BrowserSignals,
  Effect.sync(() => {
    const flags = window as LiteutilsWindow

    // The PWA events can fire before the App's actor subscribes (for example
    // beforeinstallprompt on a repeat visit). entry-client mirrors the latest
    // state on window so a late subscriber still sees it.
    const initialUpdate =
      flags.__liteutilsUpdateAvailable === true
        ? Stream.make(signal("UPDATE_AVAILABLE"))
        : Stream.empty
    const initialInstall =
      flags.__liteutilsInstallAvailable === true
        ? Stream.make(signal("INSTALL_AVAILABLE"))
        : Stream.empty

    const online = Stream.fromEventListener(window, "online").pipe(
      Stream.map(() => signal("ONLINE")),
    )
    const offline = Stream.fromEventListener(window, "offline").pipe(
      Stream.map(() => signal("OFFLINE")),
    )
    const updateAvailable = Stream.fromEventListener(window, "liteutils:update-available").pipe(
      Stream.map(() => signal("UPDATE_AVAILABLE")),
    )
    const dismissUpdate = Stream.fromEventListener(window, "liteutils:dismiss-update").pipe(
      Stream.map(() => signal("DISMISS_UPDATE")),
    )
    const installAvailable = Stream.fromEventListener(window, "liteutils:install-available").pipe(
      Stream.map(() => signal("INSTALL_AVAILABLE")),
    )
    const installed = Stream.fromEventListener(window, "liteutils:app-installed").pipe(
      Stream.map(() => signal("INSTALLED")),
    )
    const controllerChange =
      typeof navigator.serviceWorker === "undefined"
        ? Stream.empty
        : Stream.fromEventListener(navigator.serviceWorker, "controllerchange").pipe(
            Stream.map(() => signal("UPDATE_ACTIVATED")),
          )

    return BrowserSignals.of({
      events: Stream.mergeAll(
        [
          initialUpdate,
          initialInstall,
          online,
          offline,
          updateAvailable,
          dismissUpdate,
          installAvailable,
          installed,
          controllerChange,
        ],
        { concurrency: "unbounded" },
      ),
    })
  }),
)

export const staticLayer: Layer.Layer<BrowserSignals> = Layer.succeed(BrowserSignals, {
  events: Stream.empty,
})
