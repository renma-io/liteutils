import { describe, expect, it } from "vitest"
import { F, defineWorkspace } from "@liteutils/toolkit"
import { asWorkspaceDefinition } from "./workspaceValues.ts"

const fields = { outputName: F.text("Output name", "organized.pdf") }

const workspace = defineWorkspace(
  {
    id: "fake-workspace",
    icon: "list",
    kind: "workspace",
    fields,
    accepts: {
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
    },
    produces: { type: "files", tokens: ["pdf"], arity: "one" },
    presets: [
      {
        slug: "fake-workspace",
        name: "Fake Workspace",
        description: "A fake workspace used by the host boundary tests.",
        category: "pdf",
        keywords: ["fake", "workspace", "test"],
        copy: { faq: [{ q: "What is this?", a: "A test double." }] },
      },
    ],
  },
  {
    component: async () => ({ default: {} }),
    batch: { runsIn: "worker", run: async () => ({ blocks: [] }) },
  },
)

describe("asWorkspaceDefinition", () => {
  it("narrows a workspace with its batch runsIn", () => {
    expect(asWorkspaceDefinition(workspace).meta.id).toBe("fake-workspace")
  })

  it("rejects a job and a malformed batch", () => {
    expect(() =>
      asWorkspaceDefinition({ ...workspace, meta: { ...workspace.meta, kind: "job" } }),
    ).toThrow(/not a workspace/u)
    expect(() =>
      asWorkspaceDefinition({ ...workspace, batch: { runsIn: "later", run: async () => ({}) } }),
    ).toThrow(/runsIn/u)
  })
})
