import { Effect, Schema, Stream } from "effect"
import { createEffectEventStreamLogic, setupEffect } from "@xstate/effect"
import { BrowserSignals } from "@liteutils/services"

const connectivity = createEffectEventStreamLogic({
  stream: () =>
    Stream.unwrap(
      Effect.gen(function* () {
        const signals = yield* BrowserSignals
        return signals.events
      }),
    ),
})

export const PwaContext = Schema.Struct({
  online: Schema.Boolean,
  updateReady: Schema.Boolean,
  installAvailable: Schema.Boolean,
})
export type PwaContext = typeof PwaContext.Type

export const pwaLifecycleMachine = setupEffect({
  schemas: {
    context: PwaContext,
    events: {
      ONLINE: Schema.Struct({}),
      OFFLINE: Schema.Struct({}),
      UPDATE_AVAILABLE: Schema.Struct({}),
      UPDATE_ACTIVATED: Schema.Struct({}),
      DISMISS_UPDATE: Schema.Struct({}),
      INSTALL_AVAILABLE: Schema.Struct({}),
      INSTALLED: Schema.Struct({}),
    },
  },
  actors: { connectivity },
}).createMachine({
  id: "pwaLifecycle",
  initial: "unknown",
  context: {
    online: true,
    updateReady: false,
    installAvailable: false,
  },
  invoke: {
    src: "connectivity",
  },
  states: {
    unknown: {
      on: {
        ONLINE: {
          target: "online",
          context: { online: true },
        },
        OFFLINE: {
          target: "offline",
          context: { online: false },
        },
        UPDATE_AVAILABLE: {
          target: "updateReady",
          context: { updateReady: true },
        },
        INSTALL_AVAILABLE: {
          context: { installAvailable: true },
        },
        INSTALLED: {
          context: { installAvailable: false },
        },
      },
    },
    online: {
      on: {
        OFFLINE: {
          target: "offline",
          context: { online: false },
        },
        UPDATE_AVAILABLE: {
          target: "updateReady",
          context: { updateReady: true },
        },
        UPDATE_ACTIVATED: {
          context: { updateReady: false },
        },
        INSTALL_AVAILABLE: {
          context: { installAvailable: true },
        },
        INSTALLED: {
          context: { installAvailable: false },
        },
      },
    },
    offline: {
      on: {
        ONLINE: {
          target: "online",
          context: { online: true },
        },
        UPDATE_AVAILABLE: {
          target: "updateReady",
          context: { updateReady: true },
        },
        INSTALL_AVAILABLE: {
          context: { installAvailable: true },
        },
        INSTALLED: {
          context: { installAvailable: false },
        },
      },
    },
    updateReady: {
      on: {
        UPDATE_ACTIVATED: {
          target: "online",
          context: { updateReady: false, online: true },
        },
        DISMISS_UPDATE: ({ context }) => ({
          target: context.online ? "online" : "offline",
          context: { updateReady: false },
        }),
        OFFLINE: {
          context: { online: false },
        },
        INSTALL_AVAILABLE: {
          context: { installAvailable: true },
        },
        INSTALLED: {
          context: { installAvailable: false },
        },
      },
    },
  },
})
