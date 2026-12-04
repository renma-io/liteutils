import { Command } from "effect/ui"
import { Effect } from "effect"
import { Schema } from "effect"
import { WorkspaceFile } from "@liteutils/domain"
import { FileWorkspace } from "@liteutils/services"

/**
 * FileDrop deliberately keeps only names and sizes in the UI Model. The File
 * values take this Command instead, which stores them in the workspace and
 * returns the ids the tool pipeline can resolve later.
 */
export class StageFiles extends Command.Service<StageFiles>()("@liteutils/web/StageFiles", {
  args: { files: Schema.Array(Schema.instanceOf(File)) },
  success: Schema.Array(WorkspaceFile),
}) {
  static readonly layer = StageFiles.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      return ({ files }) => workspace.addFiles(files)
    }),
  )
}
