import { Command } from "effect/ui"
import { Effect, Schema } from "effect"
import type { WorkspaceStagedFile } from "@liteutils/toolkit"
import { FileWorkspace } from "@liteutils/services"

export const StagedWorkspaceFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
  file: Schema.instanceOf(File),
})
export type StagedWorkspaceFile = typeof StagedWorkspaceFile.Type

/**
 * The workspace host's one main-thread I/O command: resolve the staged ids to
 * the metadata and bytes a workspace editor needs. A missing id is skipped,
 * so a stale shell row cannot stop the rest of the files from opening.
 */
export class LoadWorkspaceFiles extends Command.Service<LoadWorkspaceFiles>()(
  "@liteutils/web/LoadWorkspaceFiles",
  {
    args: { ids: Schema.Array(Schema.String) },
    success: Schema.Array(StagedWorkspaceFile),
  },
) {
  static readonly layer = LoadWorkspaceFiles.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      return ({ ids }) =>
        Effect.gen(function* () {
          const files: Array<WorkspaceStagedFile> = []
          for (const id of ids) {
            const resolved = yield* workspace
              .resolveFiles([id])
              .pipe(Effect.orElseSucceed(() => [] as ReadonlyArray<File>))
            const file = resolved[0]
            if (file === undefined) continue
            files.push({
              id,
              name: file.name,
              size: file.size,
              mime: file.type.length > 0 ? file.type : "application/octet-stream",
              file,
            })
          }
          return files
        })
    }),
  )
}
