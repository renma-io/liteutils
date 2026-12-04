import { Schema } from "effect"

/**
 * A file retained by the workspace. `objectUrl` is intentionally optional:
 * server renders and tests never create blob URLs, while the browser layer
 * attaches them under the owning actor's Scope.
 */
export const FileArtifact = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  mime: Schema.String,
  size: Schema.Finite,
  objectUrl: Schema.optional(Schema.String),
  opfsPath: Schema.optional(Schema.String),
  createdAt: Schema.Finite,
})
export type FileArtifact = typeof FileArtifact.Type

export const WorkspaceFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  mime: Schema.String,
  size: Schema.Finite,
  lastModified: Schema.Finite,
})
export type WorkspaceFile = typeof WorkspaceFile.Type

export const outputToArtifact = (file: File, id: string): FileArtifact => ({
  id,
  name: file.name,
  mime: file.type || "application/octet-stream",
  size: file.size,
  createdAt: Date.now(),
})
