import { Command, Component } from "effect/ui"
import { Effect, Schema } from "effect"
import {
  HistoryState,
  clearHistory,
  listHistory,
  recordFileTouch,
  recordToolVisit,
} from "../historyStore.ts"

export class HistoryList extends Command.Service<HistoryList>()("@liteutils/web/HistoryList", {
  args: {},
  success: HistoryState,
}) {
  static readonly layer = HistoryList.toLayer(
    Effect.succeed(() => Effect.sync(() => listHistory())),
  )
}

/**
 * Record a file touch without changing the Desk itself. Kept separate from the
 * Desk commands so the history trail can be cleared without touching files.
 */
export class HistoryRecordFile extends Command.Service<HistoryRecordFile>()(
  "@liteutils/web/HistoryRecordFile",
  {
    args: { id: Schema.String, name: Schema.String },
    success: Component.Noop,
  },
) {
  static readonly layer = HistoryRecordFile.toLayer(
    Effect.succeed(({ id, name }) =>
      Effect.sync(() => recordFileTouch({ id, name })).pipe(Effect.as(Component.noop)),
    ),
  )
}

/**
 * Exposed for the app orchestrator to call on route changes. DeskPage does not
 * record tool visits, so opening the Desk never invents a visit to itself.
 */
export class HistoryRecordTool extends Command.Service<HistoryRecordTool>()(
  "@liteutils/web/HistoryRecordTool",
  {
    args: { slug: Schema.String, name: Schema.String },
    success: Component.Noop,
  },
) {
  static readonly layer = HistoryRecordTool.toLayer(
    Effect.succeed(({ slug, name }) =>
      Effect.sync(() => recordToolVisit({ slug, name })).pipe(Effect.as(Component.noop)),
    ),
  )
}

export class HistoryClear extends Command.Service<HistoryClear>()("@liteutils/web/HistoryClear", {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = HistoryClear.toLayer(
    Effect.succeed(() => Effect.sync(() => clearHistory()).pipe(Effect.as(Component.noop))),
  )
}
