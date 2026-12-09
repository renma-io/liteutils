/**
 * Tool handlers hand the pipeline a serializable artifact. Stack needs the
 * bytes as well, so the lazy chunk keeps the corresponding File in a small
 * local map. It never leaves this tab: the map is only read by the ZIP step.
 */
const files = new Map<string, File>()

export const rememberArtifactFile = (id: string, file: File): void => {
  files.set(id, file)
}

export const artifactFile = (id: string): File | undefined => files.get(id)

export const forgetArtifactFile = (id: string): void => {
  files.delete(id)
}
