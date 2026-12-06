import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const randomByte = (random: () => number): number =>
  Math.min(255, Math.floor(Math.max(0, random()) * 256))

const hex = (value: number): string => value.toString(16).padStart(2, "0")

const formatUuid = (bytes: Uint8Array): string => {
  const value = [...bytes].map(hex).join("")
  return [
    value.slice(0, 8),
    value.slice(8, 12),
    value.slice(12, 16),
    value.slice(16, 20),
    value.slice(20, 32),
  ].join("-")
}

const randomBytes = (length: number, random: () => number): Uint8Array =>
  Uint8Array.from({ length }, () => randomByte(random))

const uuidV4 = (random: () => number): string => {
  const bytes = randomBytes(16, random)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  return formatUuid(bytes)
}

let lastV7Timestamp = 0
let v7Sequence = 0

/** Copied from the frozen legacy generator, including the 12-bit monotonic sequence. */
const uuidV7 = (now: Date, random: () => number): string => {
  const current = now.getTime()
  if (current > lastV7Timestamp) {
    lastV7Timestamp = current
    v7Sequence = Math.floor(Math.max(0, random()) * 0x1000)
  } else {
    v7Sequence += 1
    if (v7Sequence > 0x0fff) {
      v7Sequence = 0
      lastV7Timestamp += 1
    }
  }

  const bytes = randomBytes(16, random)
  let timestamp = lastV7Timestamp
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp % 256
    timestamp = Math.floor(timestamp / 256)
  }
  bytes[6] = 0x70 | ((v7Sequence >> 8) & 0x0f)
  bytes[7] = v7Sequence & 0xff
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  return formatUuid(bytes)
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    const version = values.version === "v7" ? "v7" : "v4"
    const count = Math.min(100, Math.max(1, Math.trunc(values.count)))
    const ids = Array.from({ length: count }, () =>
      version === "v7" ? uuidV7(ctx.now, ctx.random) : uuidV4(ctx.random),
    )
    const text = ids.join("\n")

    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: "uuids.txt" }),
        B.stats([
          ["Count", `${count} UUID${count === 1 ? "" : "s"}`],
          ["Version", version === "v7" ? "v7 (time-ordered)" : "v4 (random)"],
          ["Variant", "RFC 9562"],
        ]),
        B.notice(
          "info",
          "Generated locally.",
          "Every UUID comes from the browser's cryptographic random source. Nothing is sent anywhere.",
        ),
      ],
    }
  },
})
