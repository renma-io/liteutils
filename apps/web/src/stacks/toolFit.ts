import type { CatalogTool } from "@liteutils/tools-catalog"
import { matchesJobFile } from "../hosts/jobHostModel.ts"

export interface StackCandidateFile {
  readonly name: string
  readonly mime: string
}

/**
 * The Desk palette only shows tools that can read every selected file. The
 * catalog's accept tokens are the same contract the job dropzone uses, so a
 * selection that fits there fits here.
 */
export const toolFitsFiles = (
  tool: Pick<CatalogTool, "accepts" | "acceptsMin">,
  files: ReadonlyArray<StackCandidateFile>,
): boolean => {
  if (files.length === 0) return false
  if (tool.accepts.length === 0) return false
  if (files.length < (tool.acceptsMin ?? 1)) return false
  const accepts = {
    tokens: [...tool.accepts],
    mimes: [] as ReadonlyArray<string>,
    extensions: [] as ReadonlyArray<string>,
    multiple: true,
  }
  return files.every((file) => matchesJobFile(accepts, file))
}

export const toolsForFiles = (
  tools: ReadonlyArray<CatalogTool>,
  files: ReadonlyArray<StackCandidateFile>,
): ReadonlyArray<CatalogTool> =>
  tools.filter(
    (tool) =>
      tool.io !== null &&
      tool.kind !== "recipe" &&
      toolFitsFiles(tool, files),
  )
