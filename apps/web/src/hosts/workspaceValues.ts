import type { Fields, WorkspaceDefinition } from "@liteutils/toolkit"

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * The generated registry is untyped, so the workspace host narrows once here.
 * A missing component or a malformed batch is a build bug, not user input.
 */
export const asWorkspaceDefinition = (value: unknown): WorkspaceDefinition<Fields> => {
  if (
    !isRecord(value) ||
    !isRecord(value["meta"]) ||
    value["meta"]["kind"] !== "workspace" ||
    typeof value["component"] !== "function"
  ) {
    throw new Error("The registry entry is not a workspace definition.")
  }
  const batch = value["batch"]
  if (batch !== undefined) {
    if (!isRecord(batch) || typeof batch["run"] !== "function") {
      throw new Error("The workspace batch has no run function.")
    }
    if (batch["runsIn"] !== "worker" && batch["runsIn"] !== "main") {
      throw new Error("The workspace batch has no valid runsIn.")
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
  return value as unknown as WorkspaceDefinition<Fields>
}
