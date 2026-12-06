import { describe, expect, it } from "vitest"
import { zipSync } from "fflate"
import {
  crc32,
  ensureZipName,
  inspectZip,
  readZipEntries,
  sanitizeFileName,
  sanitizeZipPath,
  uniqueZipPath,
  zipAtLevel,
  zipBytes,
} from "./zip.ts"

const text = (value: string): Uint8Array => new TextEncoder().encode(value)

const u16 = (bytes: Uint8Array, offset: number): number =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(offset, true)

const u32 = (bytes: Uint8Array, offset: number): number =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true)

const inflateRaw = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const stream = new Blob([Uint8Array.from(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

describe("shared zip writer", () => {
  it("computes the standard CRC-32 check value", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })

  it("sanitizes archive and entry names like the frozen desk helpers", () => {
    expect(sanitizeFileName("  bad/name  ", "file")).toBe("bad-name")
    expect(sanitizeFileName('a:b*c?"<>|', "file")).toBe("a-b-c-----")
    expect(sanitizeFileName("...", "file")).toBe("file")
    expect(ensureZipName("report", "batch-images.zip")).toBe("report.zip")
    expect(ensureZipName("report.ZIP", "batch-images.zip")).toBe("report.ZIP")
    expect(ensureZipName("bad/name", "batch-images.zip")).toBe("bad-name.zip")

    const used = new Set<string>()
    expect(uniqueZipPath("photo.webp", used)).toBe("photo.webp")
    expect(uniqueZipPath("PHOTO.webp", used)).toBe("PHOTO-2.webp")
    expect(uniqueZipPath("photo.webp", used)).toBe("photo-3.webp")
    expect(uniqueZipPath("README", used)).toBe("README")
    expect(uniqueZipPath("readme", used)).toBe("readme-2")
  })

  it("writes a readable ZIP with local, central and end records", async () => {
    const hello = text("hello Liteutils")
    const empty = new Uint8Array()
    const archive = await zipBytes([
      { name: "hello.txt", bytes: hello },
      { name: "empty.txt", bytes: empty },
    ])

    expect(u32(archive, 0)).toBe(0x04034b50)
    expect([0, 8]).toContain(u16(archive, 8))
    expect(archive.slice(30, 39)).toEqual(text("hello.txt").slice(0, 9))

    const nameLength = u16(archive, 26)
    const extraLength = u16(archive, 28)
    const method = u16(archive, 8)
    const compressedSize = u32(archive, 18)
    const payload = archive.slice(
      30 + nameLength + extraLength,
      30 + nameLength + extraLength + compressedSize,
    )
    expect(new TextDecoder().decode(method === 8 ? await inflateRaw(payload) : payload)).toBe(
      "hello Liteutils",
    )

    const end = archive.byteLength - 22
    expect(u32(archive, end)).toBe(0x06054b50)
    expect(u16(archive, end + 8)).toBe(2)
    expect(u16(archive, end + 10)).toBe(2)
    expect(u32(archive, end + 16)).toBeLessThan(end)
  })

  it("writes a valid empty archive", async () => {
    const archive = await zipBytes([])
    expect(archive).toHaveLength(22)
    expect(u32(archive, 0)).toBe(0x06054b50)
    expect(u16(archive, 8)).toBe(0)
  })
})

describe("shared ZIP archive reader", () => {
  it("reads entries written by the deterministic writer and by fflate", async () => {
    const hello = text("hello Liteutils")
    const empty = new Uint8Array()
    const written = await zipBytes([
      { name: "hello.txt", bytes: hello },
      { name: "empty.txt", bytes: empty },
    ])
    expect(await readZipEntries(written)).toEqual({
      "hello.txt": hello,
      "empty.txt": empty,
    })

    const leveled = await zipAtLevel(
      [
        { name: "notes/readme.txt", bytes: text("zip level six") },
        { name: "stored.bin", bytes: text("stored") },
      ],
      6,
    )
    const inspected = await inspectZip(leveled)
    expect(inspected.map((entry) => entry.name)).toEqual(["notes/readme.txt", "stored.bin"])
    expect(inspected[0]).toMatchObject({ name: "notes/readme.txt", size: 13 })
    expect(new TextDecoder().decode((await readZipEntries(leveled))["notes/readme.txt"])).toBe(
      "zip level six",
    )
  })

  it("decompresses only the included entries", async () => {
    const archive = await zipAtLevel(
      [
        { name: "keep.txt", bytes: text("keep") },
        { name: "skip.txt", bytes: text("skip") },
      ],
      6,
    )
    const selected = await readZipEntries(archive, {
      include: (entry) => entry.name === "keep.txt",
    })
    expect(Object.keys(selected)).toEqual(["keep.txt"])
    expect(new TextDecoder().decode(selected["keep.txt"])).toBe("keep")
  })

  it("refuses an archive that expands past the per-entry limit", async () => {
    const bomb = zipSync({ "huge.txt": new Uint8Array(2048) })
    await expect(readZipEntries(bomb, { limits: { maxEntryBytes: 32 } })).rejects.toThrow(
      /per entry/,
    )
    await expect(inspectZip(bomb, { maxTotalBytes: 16 })).rejects.toThrow(/safety limit/)
  })

  it("refuses too many entries and sanitizes extraction paths", async () => {
    const archive = await zipAtLevel(
      [
        { name: "one.txt", bytes: text("1") },
        { name: "two.txt", bytes: text("2") },
        { name: "three.txt", bytes: text("3") },
      ],
      6,
    )
    await expect(inspectZip(archive, { maxEntries: 2 })).rejects.toThrow(/at most 2/)

    expect(sanitizeZipPath("../../etc/passwd")).toBe("etc/passwd")
    expect(sanitizeZipPath("notes/../readme.txt")).toBe("notes/readme.txt")
    expect(sanitizeZipPath("..", "file")).toBe("file")
    expect(sanitizeZipPath("folder\\inner\\notes.txt")).toBe("folder/inner/notes.txt")
  })
})
