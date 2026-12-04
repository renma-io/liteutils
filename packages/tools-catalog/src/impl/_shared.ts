import { Stream } from "effect"
import type { FileArtifact, ToolError, ToolStreamEvent } from "@liteutils/domain"
import { ToolNotImplementedError } from "@liteutils/domain"

export const notImplemented = (
  slug: string,
  engineId: string,
): Stream.Stream<ToolStreamEvent, ToolError> =>
  Stream.fail(new ToolNotImplementedError({ toolSlug: slug, engineId }))

export const textArtifact = (
  id: string,
  name: string,
  mime: string,
  text: string,
): FileArtifact => ({
  id,
  name,
  mime,
  size: new TextEncoder().encode(text).byteLength,
  createdAt: 0,
})

export const completed = (
  pct: number,
  stage: string,
  outputs: ReadonlyArray<FileArtifact>,
): ReadonlyArray<ToolStreamEvent> => [
  { type: "PROGRESS", pct, stage },
  { type: "OUTPUTS", outputs, text: "" },
]

export const progressOnly = (pct: number, stage: string): ReadonlyArray<ToolStreamEvent> => [
  { type: "PROGRESS", pct, stage },
]
