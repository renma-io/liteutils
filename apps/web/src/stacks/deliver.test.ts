import { unzip, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import {
  collisionPath,
  deliveryName,
  planStackDelivery,
  streamZip,
  type DeliveryStack,
  type ZipSource,
} from "./deliver.ts"

const delivery = { naming: "{name}.{ext}", deliver: "auto" as const }

const item = (id: string, path: string, output: string, size = 4) => ({
  id,
  path,
  outputs: [{ path: output, size, mime: "text/plain" }],
})

const zipBytesOf = async (sources: ReadonlyArray<ZipSource>): Promise<Uint8Array> => {
  const chunks: Array<Uint8Array> = []
  await streamZip(sources, (chunk) => {
    chunks.push(chunk)
  })
  const total = chunks.reduce((size, chunk) => size + chunk.byteLength, 0)
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

const sourceOf = (path: string, text = path): ZipSource => ({
  path,
  mime: "text/plain",
  read: () => Promise.resolve(new Blob([text], { type: "text/plain" })),
})

describe("stack delivery", () => {
  it("keeps the input folders of 200 outputs in three folder trees", async () => {
    const folders = ["alpha", "beta", "gamma"] as const
    const items = Array.from({ length: 200 }, (_, index) => {
      const folder = folders[index % folders.length] ?? "alpha"
      const name = `file-${String(index + 1).padStart(3, "0")}.txt`
      return item(`item-${index}`, `${folder}/${name}`, name)
    })
    const stack: DeliveryStack = {
      id: "stack-200",
      name: "Synthetic · 200 files",
      delivery,
      items,
    }

    const plan = planStackDelivery(stack, new Date("2026-12-07T12:00:00Z"))
    const expected = items.map((entry) => entry.path).toSorted()
    expect(plan).toHaveLength(200)
    expect(plan.map((entry) => entry.path)).toEqual(items.map((entry) => entry.path))

    const zipped = await zipBytesOf(plan.map((entry) => sourceOf(entry.path)))
    const entries = unzipSync(zipped)
    expect(Object.keys(entries).toSorted()).toEqual(expected)
    expect(entries["alpha/file-001.txt"]).toBeDefined()
    for (const path of expected) {
      expect(new TextDecoder().decode(entries[path] ?? new Uint8Array())).toBe(path)
    }
  })

  it("fills the naming template and numbers collisions in the same folder", () => {
    const stack: DeliveryStack = {
      id: "stack-naming",
      name: "Naming",
      delivery: { naming: "{name}-{index}.{ext}", deliver: "zip" },
      items: [
        item("a", "photos/day-one/one.png", "one-compressed.png"),
        item("b", "photos/day-two/two.png", "two-compressed.png"),
        item("c", "photos/day-one/three.png", "three-compressed.png"),
      ],
    }

    expect(
      planStackDelivery(stack, new Date("2026-12-07T12:00:00Z")).map((entry) => entry.path),
    ).toEqual([
      "photos/day-one/one-compressed-1.png",
      "photos/day-two/two-compressed-2.png",
      "photos/day-one/three-compressed-3.png",
    ])

    const collisions: DeliveryStack = {
      ...stack,
      delivery,
      items: [
        item("a", "photos/day-one/one.png", "result.txt"),
        item("b", "photos/day-one/two.png", "result.txt"),
        item("c", "photos/day-two/three.png", "result.txt"),
      ],
    }
    expect(planStackDelivery(collisions).map((entry) => entry.path)).toEqual([
      "photos/day-one/result.txt",
      "photos/day-one/result (2).txt",
      "photos/day-two/result.txt",
    ])
  })

  it("stores already compressed outputs and deflates the rest", async () => {
    const sources: ReadonlyArray<ZipSource> = [
      {
        path: "photos/one.png",
        mime: "image/png",
        read: () => Promise.resolve(new Blob([new Uint8Array(4096)], { type: "image/png" })),
      },
      sourceOf("notes.txt", "a note that should be deflated"),
    ]
    const chunks: Array<Uint8Array> = []
    await streamZip(sources, (chunk) => {
      chunks.push(chunk)
    })
    const zipped = Uint8Array.from(chunks.flatMap((chunk) => [...chunk]))

    const compression = new Map<string, number>()
    await new Promise<void>((resolve, reject) => {
      unzip(
        zipped,
        {
          filter: (file) => {
            compression.set(file.name, file.compression)
            return false
          },
        },
        (error) => {
          if (error !== null) reject(error)
          else resolve()
        },
      )
    })
    expect(compression.get("photos/one.png")).toBe(0)
    expect(compression.get("notes.txt")).toBe(8)
  })

  it("keeps the combined fan-in output at the archive root", () => {
    const stack: DeliveryStack = {
      id: "stack-combined",
      name: "Combined",
      delivery,
      items: [item("a", "scans/one.png", "one.png")],
      combined: {
        id: "combined",
        path: "Combined output",
        outputs: [{ path: "merged.pdf", size: 9, mime: "application/pdf" }],
      },
    }
    expect(planStackDelivery(stack).map((entry) => entry.path)).toEqual([
      "scans/one.png",
      "merged.pdf",
    ])
  })

  it("uses the date token and sanitizes a name without changing its folder", () => {
    expect(deliveryName("{name}-{date}.{ext}", "report.final.txt", 1, "2026-12-07")).toBe(
      "report.final-2026-12-07.txt",
    )
    expect(collisionPath("notes/report.txt", new Set(["notes/report.txt"]))).toBe(
      "notes/report (2).txt",
    )
  })
})
