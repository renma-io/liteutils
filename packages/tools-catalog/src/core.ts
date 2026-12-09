import type { FileArtifact } from "@liteutils/domain"
import { rememberArtifactFile } from "./artifactStore.ts"

let artifactSequence = 0

/** Create a downloadable artifact with a live object URL. */
export const artifactOf = (file: File, name = file.name): FileArtifact => {
  artifactSequence += 1
  const id = `out-${Date.now().toString(36)}-${artifactSequence}`
  rememberArtifactFile(id, file)
  return {
    id,
    name,
    mime: file.type || "application/octet-stream",
    size: file.size,
    objectUrl: URL.createObjectURL(file),
    createdAt: Date.now(),
  }
}

export const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}
