import { Command, Component } from "effect/ui"
import { Effect, Schema } from "effect"
import { FileArtifact, WorkspaceFile } from "@liteutils/domain"
import { FileWorkspace } from "@liteutils/services"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import {
  DeskEntry,
  clearDesk,
  deleteDeskEntry,
  downloadDeskFile,
  listDesk,
  readDeskFile,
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

export const DeskStageResult = Schema.Struct({
  file: Schema.NullOr(WorkspaceFile),
  error: Schema.NullOr(Schema.String),
})
export type DeskStageResult = typeof DeskStageResult.Type

/**
 * Move a Desk file back into the tool workspace. The Desk owns the durable
 * copy; the workspace only needs an id for the duration of this tool page.
 */
export class DeskStageFile extends Command.Service<DeskStageFile>()(
  "@liteutils/web/DeskStageFile",
  {
    args: { id: Schema.String },
    success: DeskStageResult,
  },
) {
  static readonly layer = DeskStageFile.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      return ({ id }) =>
        Effect.gen(function* () {
          const file = yield* Effect.promise(() => readDeskFile(id).catch(() => null))
          if (file === null) {
            return {
              file: null,
              error: "That file is no longer on the Desk. Put it back and try again.",
            }
          }
          const [staged] = yield* workspace.addFiles([file])
          return staged === undefined
            ? { file: null, error: "The file could not be staged in this tab." }
            : { file: staged, error: null }
        })
    }),
  )
}

/**
 * Save a tool's outputs to the Desk. Tool handlers keep the real File next to
 * the serializable artifact, so this is a local registry lookup rather than a
 * fetch. Tools that only return text still get a useful receipt file.
 */
export class DeskSaveArtifacts extends Command.Service<DeskSaveArtifacts>()(
  "@liteutils/web/DeskSaveArtifacts",
  {
    args: {
      artifacts: Schema.Array(FileArtifact),
      text: Schema.String,
      name: Schema.String,
    },
    success: Schema.Array(DeskEntry),
  },
) {
  static readonly layer = DeskSaveArtifacts.toLayer(
    Effect.succeed(({ artifacts, text, name }) => {
      const files: Array<File> = []
      for (const artifact of artifacts) {
        const file = artifactFile(artifact.id)
        if (file === undefined) continue
        files.push(new File([file], artifact.name, { type: artifact.mime }))
      }
      if (files.length === 0 && text.trim().length > 0) {
        const safeName = name.trim().length === 0 ? "tool" : name.trim()
        files.push(new File([`${text}\n`], `${safeName}-result.txt`, { type: "text/plain" }))
      }
      if (files.length === 0) return Effect.succeed([])
      return Effect.promise(() => saveDeskFiles(files).catch(() => []))
    }),
  )
}
