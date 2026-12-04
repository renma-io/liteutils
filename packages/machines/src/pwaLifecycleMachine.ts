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
    },
  },
  actors: { connectivity },
}).createMachine({
  id: "pwaLifecycle",
  initial: "unknown",
  context: {
    online: true,
    updateReady: false,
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
      },
    },
  },
})
