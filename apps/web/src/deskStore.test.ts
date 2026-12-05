import { describe, expect, it } from "vitest"
import { DESK_QUOTA_BYTES, planDeskSave, type DeskEntry } from "./deskStore.ts"

const entry = (id: string, size: number, savedAt: number, pinned = false): DeskEntry => ({
  id,
  name: `${id}.bin`,
  mime: "application/octet-stream",
  size,
  savedAt,
  pinned,
})

describe("planDeskSave", () => {
  it("does not evict when the batch fits", () => {
    const plan = planDeskSave([entry("old", 100, 1)], 50, 1_000)
    expect(plan.error).toBeNull()
    expect(plan.evicted).toEqual([])
  })

  it("evicts oldest unpinned entries first and skips pinned files", () => {
    const existing = [
      entry("pinned-old", 200, 1, true),
      entry("oldest", 300, 2),
      entry("middle", 200, 3),
      entry("newest", 100, 4),
    ]
    const plan = planDeskSave(existing, 550, 1_000)
    expect(plan.error).toBeNull()
    expect(plan.evicted.map((item) => item.id)).toEqual(["oldest", "middle"])
  })

  it("fails without evicting when pinned files and the batch cannot fit", () => {
    const existing = [entry("pinned", 900, 1, true), entry("free", 100, 2)]
    const plan = planDeskSave(existing, 300, 1_000)
    expect(plan.evicted).toEqual([])
    expect(plan.error).toContain("Even removing every unpinned file")
    expect(plan.error).toContain("nothing was saved")
  })

  it("fails when the incoming batch alone is larger than the whole quota", () => {
    const plan = planDeskSave([], DESK_QUOTA_BYTES + 1)
    expect(plan.evicted).toEqual([])
    expect(plan.error).toContain("more than the Desk's")
  })

  it("evicts only as far as the quota boundary requires", () => {
    const existing = [entry("old", 400, 1), entry("new", 400, 2)]
    const plan = planDeskSave(existing, 300, 1_000)
    expect(plan.error).toBeNull()
    expect(plan.evicted.map((item) => item.id)).toEqual(["old"])

    const exact = planDeskSave(existing, 200, 1_000)
    expect(exact.error).toBeNull()
    expect(exact.evicted).toEqual([])
  })
})
