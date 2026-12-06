import { Command } from "effect/ui"
import { Effect, Schema } from "effect"
import type { Fields, JobDefinition } from "@liteutils/toolkit"
import { FileWorkspace } from "@liteutils/services"
import { mimeGroup } from "../blocks/shared.ts"

export const JobInspectFact = Schema.Struct({
  label: Schema.String,
  value: Schema.String,
})
export type JobInspectFact = typeof JobInspectFact.Type

export const JobFileInspection = Schema.Struct({
  id: Schema.String,
  facts: Schema.Array(JobInspectFact),
  previewUrl: Schema.NullOr(Schema.String),
})
export type JobFileInspection = typeof JobFileInspection.Type

const previewUrlFor = (file: File): string | null => {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return null
  const group = mimeGroup(file.type)
  if (group !== "image" && group !== "pdf") return null
  return URL.createObjectURL(file)
}

/**
 * The job host's one main-thread I/O command: resolve the staged files,
 * ask the implementation for its inspect facts, and mint the small preview
 * URL a file card can use. The implementation never sees the DOM.
 */
export class InspectJobFiles extends Command.Service<InspectJobFiles>()(
  "@liteutils/web/InspectJobFiles",
  {
    args: { ids: Schema.Array(Schema.String) },
    success: Schema.Array(JobFileInspection),
  },
) {
  static layer<F extends Fields>(definition: JobDefinition<F>) {
    return InspectJobFiles.toLayer(
      Effect.gen(function* () {
        const workspace = yield* FileWorkspace
        return ({ ids }) =>
          Effect.gen(function* () {
            const files = yield* workspace
              .resolveFiles(ids)
              .pipe(Effect.orElseSucceed(() => [] as ReadonlyArray<File>))
            const inspections: Array<JobFileInspection> = []
            for (const [index, file] of files.entries()) {
              const id = ids[index] ?? `job-file-${index}`
              const facts =
                definition.inspect === undefined
                  ? []
                  : yield* Effect.promise(() =>
                      definition.inspect!(file).catch(() => [] as ReadonlyArray<JobInspectFact>),
                    )
              inspections.push({
                id,
                facts: [...facts],
                previewUrl: previewUrlFor(file),
              })
            }
            return inspections
          })
      }),
    )
  }
}

export const releasePreviewUrl = (url: string | null | undefined): void => {
  if (url === null || url === undefined || url.length === 0) return
  if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") return
  URL.revokeObjectURL(url)
}
