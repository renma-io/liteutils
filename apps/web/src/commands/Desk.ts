import { Command, Component } from "effect/ui"
import { Effect, Schema } from "effect"
import {
  DeskEntry,
  clearDesk,
  deleteDeskEntry,
  downloadDeskFile,
  listDesk,
  renameDeskEntry,
  saveDeskFiles,
  setDeskPinned,
} from "../deskStore.ts"

export class DeskList extends Command.Service<DeskList>()("@liteutils/web/DeskList", {
  args: {},
  success: Schema.Array(DeskEntry),
}) {
  static readonly layer = DeskList.toLayer(
    Effect.succeed(() => Effect.promise(() => listDesk().catch(() => []))),
  )
}

export class DeskSave extends Command.Service<DeskSave>()("@liteutils/web/DeskSave", {
  args: { files: Schema.Array(Schema.instanceOf(File)) },
  success: Schema.Array(DeskEntry),
}) {
  static readonly layer = DeskSave.toLayer(
    Effect.succeed(({ files }) =>
      Effect.promise(() => saveDeskFiles(files).catch(() => [])),
    ),
  )
}

export class DeskDelete extends Command.Service<DeskDelete>()("@liteutils/web/DeskDelete", {
  args: { id: Schema.String },
  success: Component.Noop,
}) {
  static readonly layer = DeskDelete.toLayer(
    Effect.succeed(({ id }) =>
      Effect.promise(() => deleteDeskEntry(id)).pipe(Effect.as(Component.noop)),
    ),
  )
}

export class DeskRename extends Command.Service<DeskRename>()("@liteutils/web/DeskRename", {
  args: { id: Schema.String, name: Schema.String },
  success: Component.Noop,
}) {
  static readonly layer = DeskRename.toLayer(
    Effect.succeed(({ id, name }) =>
      Effect.promise(() => renameDeskEntry(id, name)).pipe(Effect.as(Component.noop)),
    ),
  )
}

export class DeskPin extends Command.Service<DeskPin>()("@liteutils/web/DeskPin", {
  args: { id: Schema.String, pinned: Schema.Boolean },
  success: Component.Noop,
}) {
  static readonly layer = DeskPin.toLayer(
    Effect.succeed(({ id, pinned }) =>
      Effect.promise(() => setDeskPinned(id, pinned)).pipe(Effect.as(Component.noop)),
    ),
  )
}

export class DeskClear extends Command.Service<DeskClear>()("@liteutils/web/DeskClear", {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = DeskClear.toLayer(
    Effect.succeed(() =>
      Effect.promise(() => clearDesk()).pipe(Effect.as(Component.noop)),
    ),
  )
}

export class DeskDownload extends Command.Service<DeskDownload>()("@liteutils/web/DeskDownload", {
  args: { id: Schema.String },
  success: Component.Noop,
}) {
  static readonly layer = DeskDownload.toLayer(
    Effect.succeed(({ id }) =>
      Effect.promise(() => downloadDeskFile(id)).pipe(Effect.as(Component.noop)),
    ),
  )
}
