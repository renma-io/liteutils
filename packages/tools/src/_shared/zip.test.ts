import { describe, expect, it } from "vitest"
import { crc32, ensureZipName, sanitizeFileName, uniqueZipPath, zipBytes } from "./zip.ts"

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
