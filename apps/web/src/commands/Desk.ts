import { Command, Component } from "effect/ui"
import { Effect, Schema } from "effect"
import { FileArtifact, WorkspaceFile } from "@liteutils/domain"
import { FileWorkspace } from "@liteutils/services"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import {
  DESK_QUOTA_BYTES,
  DeskEntry,
  DeskEvictResult,
  DeskPreviewResult,
  DeskSaveResult,
  clearDesk,
  deleteDeskEntry,
  downloadDeskFile,
  evictOldestDeskEntries,
  listDesk,
  previewDeskFile,
  readDeskFile,
  releaseDeskPreviewUrl,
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
  success: DeskSaveResult,
}) {
  static readonly layer = DeskSave.toLayer(
    Effect.succeed(({ files }) =>
      Effect.promise(() =>
        saveDeskFiles(files).catch(
          (): DeskSaveResult => ({
            entries: [],
            evicted: 0,
            error: "The files could not be saved to the Desk. Nothing was written.",
          }),
        ),
      ),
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
    Effect.succeed(() => Effect.promise(() => clearDesk()).pipe(Effect.as(Component.noop))),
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

export class DeskEvict extends Command.Service<DeskEvict>()("@liteutils/web/DeskEvict", {
  args: { targetBytes: Schema.optional(Schema.Finite) },
  success: DeskEvictResult,
}) {
  static readonly layer = DeskEvict.toLayer(
    Effect.succeed(({ targetBytes }) =>
      Effect.promise(() =>
        evictOldestDeskEntries(targetBytes).catch(
          (): DeskEvictResult => ({
            evicted: 0,
            freedBytes: 0,
            error: "The oldest files could not be removed from the Desk. Nothing changed.",
          }),
        ),
      ),
    ),
  )
}

export class DeskPreview extends Command.Service<DeskPreview>()("@liteutils/web/DeskPreview", {
  args: { id: Schema.String },
  success: DeskPreviewResult,
}) {
  static readonly layer = DeskPreview.toLayer(
    Effect.succeed(({ id }) =>
      Effect.promise(() =>
        previewDeskFile(id).catch(
          (): DeskPreviewResult => ({
            id,
            kind: "other",
            url: null,
            text: null,
            error: "That file could not be previewed.",
          }),
        ),
      ),
    ),
  )
}

export class DeskPreviewClose extends Command.Service<DeskPreviewClose>()(
  "@liteutils/web/DeskPreviewClose",
  {
    args: { url: Schema.NullOr(Schema.String) },
    success: Component.Noop,
  },
) {
  static readonly layer = DeskPreviewClose.toLayer(
    Effect.succeed(({ url }) =>
      Effect.sync(() => releaseDeskPreviewUrl(url)).pipe(Effect.as(Component.noop)),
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
 *
 * The public success shape stays `Array<DeskEntry>` because ToolPageFrame
 * consumes it; quota failure is reported as an empty list there. The Desk page
 * uses `DeskSave` directly to show the eviction/error detail.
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
      return Effect.promise(() =>
        saveDeskFiles(files)
          .then((result) => (result.error === null ? result.entries : []))
          .catch(() => []),
      )
    }),
  )
}

export const DeskStageManyResult = Schema.Struct({
  files: Schema.Array(WorkspaceFile),
  error: Schema.NullOr(Schema.String),
})
export type DeskStageManyResult = typeof DeskStageManyResult.Type

/**
 * Stage several Desk files for a stack in one command. The Desk entries stay
 * on the shelf; only workspace ids travel to the stack command.
 */
export class DeskStageMany extends Command.Service<DeskStageMany>()(
  "@liteutils/web/DeskStageMany",
  {
    args: { ids: Schema.Array(Schema.String) },
    success: DeskStageManyResult,
  },
) {
  static readonly layer = DeskStageMany.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      return ({ ids }) =>
        Effect.gen(function* () {
          const files: Array<File> = []
          for (const id of ids) {
            const file = yield* Effect.promise(() => readDeskFile(id).catch(() => null))
            if (file === null) {
              return {
                files: [],
                error: "One of those Desk files is no longer on the shelf. Put it back and try again.",
              }
            }
            files.push(file)
          }
          const staged = yield* workspace.addFiles(files)
          return staged.length === ids.length
            ? { files: staged, error: null }
            : {
                files: [],
                error: "The Desk files could not be staged in this tab.",
              }
        }).pipe(
          Effect.catchCause(() =>
            Effect.succeed({
              files: [],
              error: "The Desk files could not be staged in this tab.",
            }),
          ),
        )
    }),
  )
}

export { DESK_QUOTA_BYTES }
