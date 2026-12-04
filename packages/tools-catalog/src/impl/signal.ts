import type { ToolModule } from "../index.ts"
import {
  base64FromBytes,
  bytesFromBase64,
  clamp,
  defineGeneratorTool,
  defineTextTool,
  defineTool,
  fail,
  fileExtension,
  formatBytes,
  makeFile,
  optionBoolean,
  optionNumber,
  optionString,
  readFileBytes,
  requireFile,
  requireText,
  round,
} from "./core.ts"

/* -------------------------------------------------------------------------- */
/* Shared random + encoding helpers                                           */
/* -------------------------------------------------------------------------- */

const cryptoApi = (): Crypto => globalThis.crypto

const randomBytes = (length: number): Uint8Array => {
  const bytes = new Uint8Array(length)
  cryptoApi().getRandomValues(bytes)
  return bytes
}

/** Unbiased random integer in [0, max). */
const randomIndex = (max: number): number => {
  if (!Number.isInteger(max) || max <= 0) return 0
  const buffer = new Uint32Array(1)
  const range = 0x1_0000_0000
  const limit = Math.floor(range / max) * max
  for (;;) {
    cryptoApi().getRandomValues(buffer)
    const value = buffer[0] ?? 0
    if (value < limit) return value % max
  }
}

const concatBytes = (...parts: ReadonlyArray<Uint8Array>): Uint8Array => {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

/** Copy into an ArrayBuffer so the value satisfies BufferSource and BlobPart. */
const arrayBufferOf = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The data could not be read."

const strengthLabel = (bits: number): string => {
  if (bits >= 128) return "very strong"
  if (bits >= 80) return "strong"
  if (bits >= 60) return "good"
  if (bits >= 40) return "fair"
  return "weak"
}

const formatBits = (bits: number): string => `${round(bits, 1).toFixed(1)} bits`

const passphraseOf = (input: Parameters<typeof optionString>[0]): string => {
  const passphrase = optionString(input, "passphrase", "")
  if (passphrase.length === 0) {
    return fail("Add a passphrase first. It is the only key to this file or message.")
  }
  return passphrase
}

/* -------------------------------------------------------------------------- */
/* Password generator                                                        */
/* -------------------------------------------------------------------------- */

const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWERCASE = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~"
const AMBIGUOUS = new Set(["I", "l", "1", "O", "0", "o"])

const filterAmbiguous = (pool: string, exclude: boolean): string =>
  exclude
    ? Array.from(pool)
        .filter((character) => !AMBIGUOUS.has(character))
        .join("")
    : pool

const passwordGenerator = defineGeneratorTool(
  "password-generator",
  (input) => {
    const length = clamp(Math.trunc(optionNumber(input, "length", 20)), 4, 256)
    const excludeAmbiguous = optionBoolean(input, "excludeAmbiguous", false)
    const groups: Array<string> = []
    const labels: Array<string> = []

    if (optionBoolean(input, "uppercase", true)) {
      groups.push(filterAmbiguous(UPPERCASE, excludeAmbiguous))
      labels.push("uppercase")
    }
    if (optionBoolean(input, "lowercase", true)) {
      groups.push(filterAmbiguous(LOWERCASE, excludeAmbiguous))
      labels.push("lowercase")
    }
    if (optionBoolean(input, "digits", true)) {
      groups.push(filterAmbiguous(DIGITS, excludeAmbiguous))
      labels.push("digits")
    }
    if (optionBoolean(input, "symbols", true)) {
      groups.push(SYMBOLS)
      labels.push("symbols")
    }

    const selected = groups.filter((group) => group.length > 0)
    if (selected.length === 0) {
      return fail("Choose at least one character set for the password.")
    }
    if (selected.length > length) {
      return fail("The password is shorter than the number of selected character sets.")
    }

    const pool = selected.join("")
    const characters: Array<string> = selected.map((group) => group.charAt(randomIndex(group.length)))
    while (characters.length < length) {
      characters.push(pool.charAt(randomIndex(pool.length)))
    }
    for (let index = characters.length - 1; index > 0; index -= 1) {
      const swapIndex = randomIndex(index + 1)
      const current = characters[index] ?? ""
      characters[index] = characters[swapIndex] ?? ""
      characters[swapIndex] = current
    }

    const bits = length * Math.log2(pool.length)
    return [
      characters.join(""),
      "",
      `${length} characters · ${pool.length} possible symbols · ${formatBits(bits)} (${strengthLabel(bits)})`,
      `${labels.join(", ")}${excludeAmbiguous ? " · ambiguous characters excluded" : ""}`,
      "",
      "Generated with the browser's cryptographic random source.",
    ].join("\n")
  },
  "Generated",
)

/* -------------------------------------------------------------------------- */
/* Passphrase generator                                                      */
/* -------------------------------------------------------------------------- */

const WORD_LIST: ReadonlyArray<string> = [
  "acorn", "amber", "apple", "apron", "aspen", "badge", "bagel", "bamboo",
  "barrel", "basil", "beetle", "berry", "birch", "blanket", "blossom", "bonfire",
  "bottle", "boulder", "breeze", "broccoli", "brook", "bucket", "buffalo", "butter",
  "cabin", "cactus", "candle", "canvas", "carpet", "castle", "cedar", "chalk",
  "chess", "chisel", "circle", "coast", "cobalt", "coffee", "compass", "copper",
  "cosmos", "cotton", "crown", "cushion", "dahlia", "dancer", "dawn", "denim",
  "diamond", "dolphin", "donkey", "drum", "dune", "earth", "emerald", "engine",
  "feather", "fern", "ferry", "fig", "finch", "fjord", "flute", "forest",
  "fountain", "frost", "galaxy", "garlic", "ginger", "glacier", "globe", "gold",
  "granite", "grassy", "grove", "harbor", "heron", "hickory", "horizon", "hunter",
  "ivory", "jasmine", "jelly", "jungle", "keyboard", "kite", "koala", "lagoon",
  "lantern", "lavender", "leaf", "lentil", "letter", "lilac", "lion", "lobster",
  "lotus", "lunar", "mango", "maple", "meadow", "melon", "mint", "mitten",
  "monsoon", "moose", "moss", "mountain", "napkin", "nebula", "needle", "nickel",
  "night", "oasis", "olive", "onion", "orange", "orchid", "otter", "oyster",
  "paddle", "paper", "parrot", "peach", "pebble", "pencil", "pepper", "piano",
  "pigeon", "pine", "planet", "plum", "polar", "poppy", "potato", "pumpkin",
  "quilt", "rabbit", "radish", "rain", "reed", "river", "robin", "rose",
  "saffron", "sage", "salmon", "sapphire", "satchel", "school", "scissors", "shadow",
  "silver", "sketch", "sleigh", "smile", "snow", "solar", "spice", "spider",
  "spring", "squash", "stable", "statue", "stone", "storm", "straw", "summer",
  "sunflower", "swallow", "table", "tangerine", "thistle", "thunder", "timber", "tomato",
  "topaz", "tower", "trail", "train", "tunnel", "umbrella", "valley", "velvet",
  "wagon", "walnut", "weasel", "wheat", "willow", "window", "wolf", "wonder",
  "wool", "yellow", "yonder", "zephyr", "correct", "horse", "battery", "staple",
]

const passphraseGenerator = defineGeneratorTool(
  "passphrase-generator",
  (input) => {
    const count = clamp(Math.trunc(optionNumber(input, "words", 4)), 2, 16)
    const separator = optionString(input, "separator", "-")
    const capitalize = optionBoolean(input, "capitalize", false)
    const words: Array<string> = []
    for (let index = 0; index < count; index += 1) {
      const word = WORD_LIST[randomIndex(WORD_LIST.length)] ?? "acorn"
      words.push(capitalize ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word)
    }
    const phrase = words.join(separator)
    const bits = count * Math.log2(WORD_LIST.length)
    return [
      phrase,
      "",
      `${count} words from a ${WORD_LIST.length}-word list · ${formatBits(bits)} (${strengthLabel(bits)})`,
      `Separator: ${separator.length === 0 ? "(none)" : JSON.stringify(separator)}${capitalize ? " · capitalized" : ""}`,
      "",
      "Four to six words is a good target for most accounts.",
    ].join("\n")
  },
  "Generated",
)

/* -------------------------------------------------------------------------- */
/* UUID generator                                                            */
/* -------------------------------------------------------------------------- */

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

const uuidV4 = (): string => {
  const bytes = randomBytes(16)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  return formatUuid(bytes)
}

let lastV7Timestamp = 0
let v7Sequence = 0

const uuidV7 = (): string => {
  const now = Date.now()
  if (now > lastV7Timestamp) {
    lastV7Timestamp = now
    v7Sequence = randomIndex(0x1000)
  } else {
    v7Sequence += 1
    if (v7Sequence > 0x0fff) {
      v7Sequence = 0
      lastV7Timestamp += 1
    }
  }

  const bytes = randomBytes(16)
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

const uuidGenerator = defineGeneratorTool(
  "uuid-generator",
  (input) => {
    const version = optionString(input, "version", "v4")
    const count = clamp(Math.trunc(optionNumber(input, "count", 5)), 1, 100)
    const make = version === "v7" ? uuidV7 : uuidV4
    return Array.from({ length: count }, () => make()).join("\n")
  },
  "Stamped",
)

/* -------------------------------------------------------------------------- */
/* AES-256-GCM encryption                                                    */
/* -------------------------------------------------------------------------- */

const TEXT_PREFIX = "enc1:"
const SALT_LENGTH = 16
const IV_LENGTH = 12
const TAG_LENGTH = 16
const PBKDF2_ITERATIONS = 100_000
const FILE_MAGIC = [0x4c, 0x55, 0x54, 0x53, 0x49, 0x47, 0x31] as const // LUTSIG1

const deriveAesKey = async (passphrase: string, salt: Uint8Array): Promise<CryptoKey> => {
  const material = await cryptoApi().subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  )
  return cryptoApi().subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: arrayBufferOf(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  )
}

const encryptPayload = async (plain: Uint8Array, passphrase: string): Promise<Uint8Array> => {
  const salt = randomBytes(SALT_LENGTH)
  const iv = randomBytes(IV_LENGTH)
  const key = await deriveAesKey(passphrase, salt)
  const cipher = await cryptoApi().subtle.encrypt(
    { name: "AES-GCM", iv: arrayBufferOf(iv) },
    key,
    arrayBufferOf(plain),
  )
  return concatBytes(salt, iv, new Uint8Array(cipher))
}

const decryptPayload = async (
  payload: Uint8Array,
  passphrase: string,
  target: "message" | "file",
): Promise<Uint8Array> => {
  if (payload.length < SALT_LENGTH + IV_LENGTH + TAG_LENGTH) {
    throw new Error(`The encrypted ${target} is incomplete or damaged.`)
  }
  const salt = payload.slice(0, SALT_LENGTH)
  const iv = payload.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
  const cipher = payload.slice(SALT_LENGTH + IV_LENGTH)
  const key = await deriveAesKey(passphrase, salt)
  try {
    const plain = await cryptoApi().subtle.decrypt(
      { name: "AES-GCM", iv: arrayBufferOf(iv) },
      key,
      arrayBufferOf(cipher),
    )
    return new Uint8Array(plain)
  } catch {
    throw new Error(
      `Wrong passphrase or the encrypted ${target} is damaged. Check the passphrase and try again.`,
    )
  }
}

const encryptTextTool = defineTextTool(
  "encrypt-text",
  async (text, input) => {
    if (text.length === 0) return fail("Add the text you want to lock first.")
    const passphrase = passphraseOf(input)
    const payload = await encryptPayload(new TextEncoder().encode(text), passphrase)
    return `${TEXT_PREFIX}${base64FromBytes(payload)}`
  },
  "Locked",
)

const decryptTextTool = defineTextTool(
  "decrypt-text",
  async (text, input) => {
    const passphrase = passphraseOf(input)
    const value = text.trim()
    if (!value.startsWith(TEXT_PREFIX)) {
      return fail("This is not a Text Lock message. It should start with enc1:.")
    }
    const encoded = value.slice(TEXT_PREFIX.length).replace(/\s+/g, "")
    let payload: Uint8Array
    try {
      payload = bytesFromBase64(encoded)
    } catch {
      return fail("The Text Lock payload is not valid Base64. Check for a missing character.")
    }
    const plain = await decryptPayload(payload, passphrase, "message")
    return new TextDecoder().decode(plain)
  },
  "Unlocked",
)

const hasFileMagic = (bytes: Uint8Array): boolean =>
  FILE_MAGIC.every((byte, index) => bytes[index] === byte)

const encryptedName = (name: string): string =>
  name.toLowerCase().endsWith(".enc") ? name : `${name}.enc`

const decryptedName = (name: string): string => {
  if (name.toLowerCase().endsWith(".enc")) return name.slice(0, -4)
  const extension = fileExtension(name)
  if (extension.length === 0) return `${name}.decrypted`
  return `${name.slice(0, -extension.length)}.decrypted${extension}`
}

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".json": "application/json",
  ".csv": "text/csv",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".zip": "application/zip",
  ".svg": "image/svg+xml",
}

const mimeForName = (name: string): string =>
  MIME_BY_EXTENSION[fileExtension(name)] ?? "application/octet-stream"

const encryptFileTool = defineTool(
  "encrypt-file",
  async (input) => {
    const file = requireFile(input)
    const passphrase = passphraseOf(input)
    const plain = await readFileBytes(file)
    const payload = await encryptPayload(plain, passphrase)
    const sealed = concatBytes(Uint8Array.from(FILE_MAGIC), payload)
    const name = encryptedName(file.name)
    return {
      files: [makeFile(name, "application/octet-stream", [arrayBufferOf(sealed)])],
      text: [
        `Locked ${file.name} → ${name}`,
        `${formatBytes(file.size)} → ${formatBytes(sealed.length)}`,
        "AES-256-GCM · PBKDF2-SHA-256 · 100,000 rounds",
        "",
        "Keep the passphrase somewhere safe. There is no recovery key.",
      ].join("\n"),
    }
  },
  "Locked",
)

const decryptFileTool = defineTool(
  "decrypt-file",
  async (input) => {
    const file = requireFile(input)
    const passphrase = passphraseOf(input)
    const bytes = await readFileBytes(file)
    if (!hasFileMagic(bytes)) {
      return fail(
        "This is not a File Lock .enc file. Choose a file made by File Lock, or use Text Unlock for enc1: text.",
      )
    }
    const payload = bytes.slice(FILE_MAGIC.length)
    const plain = await decryptPayload(payload, passphrase, "file")
    const name = decryptedName(file.name)
    return {
      files: [makeFile(name, mimeForName(name), [arrayBufferOf(plain)])],
      text: [
        `Unlocked ${file.name} → ${name}`,
        `${formatBytes(file.size)} → ${formatBytes(plain.length)}`,
        "AES-256-GCM · PBKDF2-SHA-256 · 100,000 rounds",
      ].join("\n"),
    }
  },
  "Unlocked",
)

/* -------------------------------------------------------------------------- */
/* EXIF + PNG metadata                                                       */
/* -------------------------------------------------------------------------- */

interface GpsFields {
  readonly latitude?: number
  readonly longitude?: number
  readonly altitude?: number
  readonly timestamp?: string
}

interface ExifFields {
  readonly make?: string
  readonly model?: string
  readonly dateTime?: string
  readonly capturedAt?: string
  readonly orientation?: number
  readonly width?: number
  readonly height?: number
  readonly gps?: GpsFields
}

interface TiffEntry {
  readonly tag: number
  readonly type: number
  readonly count: number
  readonly valueStart: number
}

const TYPE_SIZES: Readonly<Record<number, number>> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  6: 1,
  7: 1,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
}

const ORIENTATION_LABELS: Readonly<Record<number, string>> = {
  1: "normal",
  2: "mirror horizontal",
  3: "rotate 180°",
  4: "mirror vertical",
  5: "mirror horizontal and rotate 270° clockwise",
  6: "rotate 90° clockwise",
  7: "mirror horizontal and rotate 90° clockwise",
  8: "rotate 270° clockwise",
}

const exifAscii = (bytes: Uint8Array, start: number, length: number): string => {
  let end = start + length
  for (let index = start; index < end; index += 1) {
    if (bytes[index] === 0) {
      end = index
      break
    }
  }
  return new TextDecoder().decode(bytes.subarray(start, end)).trim()
}

const parseTiff = (bytes: Uint8Array, tiffStart: number): ExifFields => {
  if (tiffStart + 8 > bytes.length) throw new Error("The EXIF header is truncated.")
  const order = String.fromCharCode(bytes[tiffStart] ?? 0, bytes[tiffStart + 1] ?? 0)
  if (order !== "II" && order !== "MM") throw new Error("The EXIF byte order is not valid.")
  const little = order === "II"
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ensure = (offset: number, length: number): void => {
    if (offset < 0 || length < 0 || offset + length > bytes.length) {
      throw new Error("The EXIF block points outside the file.")
    }
  }
  const u16 = (offset: number): number => {
    ensure(offset, 2)
    return view.getUint16(offset, little)
  }
  const u32 = (offset: number): number => {
    ensure(offset, 4)
    return view.getUint32(offset, little)
  }
  const i32 = (offset: number): number => {
    ensure(offset, 4)
    return view.getInt32(offset, little)
  }
  const magic = u16(tiffStart + 2)
  if (magic !== 42) throw new Error("The EXIF TIFF header is not valid.")

  const readIfd = (relativeOffset: number): ReadonlyArray<TiffEntry> => {
    const ifdStart = tiffStart + relativeOffset
    const count = u16(ifdStart)
    if (count > 1024) throw new Error("The EXIF directory is unusually large.")
    ensure(ifdStart + 2, count * 12)
    const entries: Array<TiffEntry> = []
    for (let index = 0; index < count; index += 1) {
      const entry = ifdStart + 2 + index * 12
      const tag = u16(entry)
      const type = u16(entry + 2)
      const valueCount = u32(entry + 4)
      const size = TYPE_SIZES[type]
      if (size === undefined) continue
      const total = size * valueCount
      if (total > bytes.length || valueCount > 1_000_000) continue
      const valueStart = total <= 4 ? entry + 8 : tiffStart + u32(entry + 8)
      ensure(valueStart, total)
      entries.push({ tag, type, count: valueCount, valueStart })
    }
    return entries
  }

  const find = (entries: ReadonlyArray<TiffEntry>, tag: number): TiffEntry | undefined =>
    entries.find((entry) => entry.tag === tag)

  const asciiOf = (entries: ReadonlyArray<TiffEntry>, tag: number): string | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined || (entry.type !== 2 && entry.type !== 7)) return undefined
    const value = exifAscii(bytes, entry.valueStart, entry.count)
    return value.length === 0 ? undefined : value
  }

  const unsignedOf = (entries: ReadonlyArray<TiffEntry>, tag: number): number | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined) return undefined
    if (entry.type === 1 || entry.type === 7) return bytes[entry.valueStart]
    if (entry.type === 3) return view.getUint16(entry.valueStart, little)
    if (entry.type === 4) return view.getUint32(entry.valueStart, little)
    return undefined
  }

  const pointerOf = (entries: ReadonlyArray<TiffEntry>, tag: number): number | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined || entry.type !== 4) return undefined
    return view.getUint32(entry.valueStart, little)
  }

  const rationalsOf = (
    entries: ReadonlyArray<TiffEntry>,
    tag: number,
  ): ReadonlyArray<number> | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined) return undefined
    const values: Array<number> = []
    if (entry.type === 5) {
      for (let index = 0; index < entry.count; index += 1) {
        const offset = entry.valueStart + index * 8
        const numerator = view.getUint32(offset, little)
        const denominator = view.getUint32(offset + 4, little)
        values.push(denominator === 0 ? 0 : numerator / denominator)
      }
      return values
    }
    if (entry.type === 10) {
      for (let index = 0; index < entry.count; index += 1) {
        const offset = entry.valueStart + index * 8
        const numerator = i32(offset)
        const denominator = i32(offset + 4)
        values.push(denominator === 0 ? 0 : numerator / denominator)
      }
      return values
    }
    if (entry.type === 3 || entry.type === 4) {
      for (let index = 0; index < entry.count; index += 1) {
        values.push(
          entry.type === 3
            ? view.getUint16(entry.valueStart + index * 2, little)
            : view.getUint32(entry.valueStart + index * 4, little),
        )
      }
      return values
    }
    return undefined
  }

  const ifd0Offset = u32(tiffStart + 4)
  const ifd0 = readIfd(ifd0Offset)

  const make = asciiOf(ifd0, 0x010f)
  const model = asciiOf(ifd0, 0x0110)
  const dateTime = asciiOf(ifd0, 0x0132)
  const orientation = unsignedOf(ifd0, 0x0112)
  const width = unsignedOf(ifd0, 0x0100)
  const height = unsignedOf(ifd0, 0x0101)

  let capturedAt: string | undefined
  let exifWidth: number | undefined
  let exifHeight: number | undefined
  const exifOffset = pointerOf(ifd0, 0x8769)
  if (exifOffset !== undefined) {
    const exifIfd = readIfd(exifOffset)
    capturedAt = asciiOf(exifIfd, 0x9003) ?? asciiOf(exifIfd, 0x9004)
    exifWidth = unsignedOf(exifIfd, 0xa002)
    exifHeight = unsignedOf(exifIfd, 0xa003)
  }

  let gps: GpsFields | undefined
  const gpsOffset = pointerOf(ifd0, 0x8825)
  if (gpsOffset !== undefined) {
    const gpsIfd = readIfd(gpsOffset)
    const latitudeRef = asciiOf(gpsIfd, 0x0001) ?? ""
    const longitudeRef = asciiOf(gpsIfd, 0x0003) ?? ""
    const latitudeParts = rationalsOf(gpsIfd, 0x0002)
    const longitudeParts = rationalsOf(gpsIfd, 0x0004)
    const toDecimal = (parts: ReadonlyArray<number> | undefined, ref: string): number | undefined => {
      if (parts === undefined || parts.length < 3) return undefined
      const degrees = parts[0] ?? 0
      const minutes = parts[1] ?? 0
      const seconds = parts[2] ?? 0
      let value = degrees + minutes / 60 + seconds / 3600
      if (ref.toUpperCase() === "S" || ref.toUpperCase() === "W") value = -value
      return Number.isFinite(value) ? round(value, 6) : undefined
    }
    const latitude = toDecimal(latitudeParts, latitudeRef)
    const longitude = toDecimal(longitudeParts, longitudeRef)

    let altitude: number | undefined
    const altitudeParts = rationalsOf(gpsIfd, 0x0006)
    if (altitudeParts?.[0] !== undefined) {
      const altitudeRef = unsignedOf(gpsIfd, 0x0005) ?? 0
      altitude = round(altitudeRef === 1 ? -altitudeParts[0] : altitudeParts[0], 2)
    }

    let timestamp: string | undefined
    const dateStamp = asciiOf(gpsIfd, 0x001d)
    const timeParts = rationalsOf(gpsIfd, 0x0007)
    if (dateStamp !== undefined && timeParts !== undefined && timeParts.length >= 3) {
      const hour = String(Math.trunc(timeParts[0] ?? 0)).padStart(2, "0")
      const minute = String(Math.trunc(timeParts[1] ?? 0)).padStart(2, "0")
      const second = String(Math.trunc(timeParts[2] ?? 0)).padStart(2, "0")
      timestamp = `${dateStamp.replaceAll(":", "-")} ${hour}:${minute}:${second} UTC`
    }

    if (
      latitude !== undefined ||
      longitude !== undefined ||
      altitude !== undefined ||
      timestamp !== undefined
    ) {
      gps = {
        ...(latitude === undefined ? {} : { latitude }),
        ...(longitude === undefined ? {} : { longitude }),
        ...(altitude === undefined ? {} : { altitude }),
        ...(timestamp === undefined ? {} : { timestamp }),
      }
    }
  }

  const finalWidth = width ?? exifWidth
  const finalHeight = height ?? exifHeight

  return {
    ...(make === undefined ? {} : { make }),
    ...(model === undefined ? {} : { model }),
    ...(dateTime === undefined ? {} : { dateTime }),
    ...(capturedAt === undefined ? {} : { capturedAt }),
    ...(orientation === undefined ? {} : { orientation }),
    ...(finalWidth === undefined ? {} : { width: finalWidth }),
    ...(finalHeight === undefined ? {} : { height: finalHeight }),
    ...(gps === undefined ? {} : { gps }),
  }
}

interface JpegScan {
  readonly width?: number
  readonly height?: number
  readonly tiffStart?: number
}

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

const scanJpeg = (bytes: Uint8Array): JpegScan => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("This is not a JPEG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width: number | undefined
  let height: number | undefined
  let tiffStart: number | undefined
  let offset = 2

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    let markerStart = offset
    while (markerStart < bytes.length && bytes[markerStart] === 0xff) markerStart += 1
    if (markerStart >= bytes.length) break
    const marker = bytes[markerStart] ?? 0
    offset = markerStart + 1

    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) break
    const length = view.getUint16(offset, false)
    if (length < 2 || offset + length > bytes.length) break
    const dataStart = offset + 2

    if (JPEG_SOF_MARKERS.has(marker) && length >= 7) {
      height = view.getUint16(dataStart + 1, false)
      width = view.getUint16(dataStart + 3, false)
    }

    if (
      marker === 0xe1 &&
      length >= 8 &&
      bytes[dataStart] === 0x45 &&
      bytes[dataStart + 1] === 0x78 &&
      bytes[dataStart + 2] === 0x69 &&
      bytes[dataStart + 3] === 0x66 &&
      bytes[dataStart + 4] === 0 &&
      bytes[dataStart + 5] === 0 &&
      tiffStart === undefined
    ) {
      tiffStart = dataStart + 6
    }

    offset += length
  }

  return {
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    ...(tiffStart === undefined ? {} : { tiffStart }),
  }
}

interface PngScan {
  readonly width?: number
  readonly height?: number
  readonly text: Readonly<Record<string, string>>
  readonly tiffStart?: number
  readonly warnings: ReadonlyArray<string>
}

const findNull = (bytes: Uint8Array, start: number, end: number): number => {
  for (let index = start; index < end; index += 1) {
    if (bytes[index] === 0) return index
  }
  return -1
}

const inflateBytes = async (data: Uint8Array): Promise<Uint8Array> => {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot decompress the compressed PNG text.")
  }
  const stream = new Blob([arrayBufferOf(data)]).stream().pipeThrough(new DecompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const pngTextValue = async (
  bytes: Uint8Array,
  type: string,
  start: number,
  end: number,
): Promise<{ readonly keyword: string; readonly value: string } | undefined> => {
  const firstNull = findNull(bytes, start, end)
  if (firstNull <= start) return undefined
  const keyword = new TextDecoder("iso-8859-1").decode(bytes.subarray(start, firstNull))
  if (type === "tEXt") {
    return {
      keyword,
      value: new TextDecoder("iso-8859-1").decode(bytes.subarray(firstNull + 1, end)),
    }
  }
  if (type === "zTXt") {
    if (firstNull + 2 > end) return undefined
    if (bytes[firstNull + 1] !== 0) throw new Error("Unsupported PNG text compression.")
    const plain = await inflateBytes(bytes.subarray(firstNull + 2, end))
    return { keyword, value: new TextDecoder("iso-8859-1").decode(plain) }
  }
  if (type === "iTXt") {
    if (firstNull + 3 > end) return undefined
    const compressed = bytes[firstNull + 1] === 1
    const languageEnd = findNull(bytes, firstNull + 3, end)
    if (languageEnd === -1) return undefined
    const translatedEnd = findNull(bytes, languageEnd + 1, end)
    if (translatedEnd === -1) return undefined
    const textBytes = bytes.subarray(translatedEnd + 1, end)
    const plain = compressed ? await inflateBytes(textBytes) : textBytes
    return { keyword, value: new TextDecoder().decode(plain) }
  }
  return undefined
}

const scanPng = async (bytes: Uint8Array): Promise<PngScan> => {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (bytes.length < 8 || !signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error("This is not a PNG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width: number | undefined
  let height: number | undefined
  let tiffStart: number | undefined
  const text: Record<string, string> = {}
  const warnings: Array<string> = []
  let offset = 8

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    )
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > bytes.length) {
      warnings.push("The PNG ends before its last chunk.")
      break
    }
    if (type === "IHDR" && length >= 8) {
      width = view.getUint32(dataStart, false)
      height = view.getUint32(dataStart + 4, false)
    } else if (type === "eXIf" && tiffStart === undefined) {
      tiffStart = dataStart
    } else if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      try {
        const chunk = await pngTextValue(bytes, type, dataStart, dataEnd)
        if (chunk !== undefined) {
          const previous = text[chunk.keyword]
          text[chunk.keyword] =
            previous === undefined ? chunk.value : `${previous}\n${chunk.value}`
        }
      } catch (cause) {
        warnings.push(`PNG ${type} chunk could not be read: ${messageOf(cause)}`)
      }
    }
    offset = dataEnd + 4
    if (type === "IEND") break
  }

  return {
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    text,
    ...(tiffStart === undefined ? {} : { tiffStart }),
    warnings,
  }
}

const exifViewer = defineTool(
  "exif-viewer",
  async (input) => {
    const file = requireFile(input)
    const bytes = await readFileBytes(file)
    const warnings: Array<string> = []
    const receipt: Record<string, unknown> = {
      file: file.name,
      bytes: file.size,
      mime: file.type || "unknown",
    }

    let exif: ExifFields = {}
    let format = "unknown"
    let width: number | undefined
    let height: number | undefined
    let pngText: Readonly<Record<string, string>> | undefined

    const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
    const isPng =
      bytes.length >= 8 &&
      bytes[0] === 137 &&
      bytes[1] === 80 &&
      bytes[2] === 78 &&
      bytes[3] === 71

    if (isJpeg) {
      format = "JPEG"
      const scan = scanJpeg(bytes)
      width = scan.width
      height = scan.height
      if (scan.tiffStart !== undefined) {
        try {
          exif = parseTiff(bytes, scan.tiffStart)
        } catch (cause) {
          warnings.push(`EXIF could not be read: ${messageOf(cause)}`)
        }
      } else {
        warnings.push("No EXIF block was found in this JPEG.")
      }
    } else if (isPng) {
      format = "PNG"
      const scan = await scanPng(bytes)
      width = scan.width
      height = scan.height
      pngText = scan.text
      warnings.push(...scan.warnings)
      if (scan.tiffStart !== undefined) {
        try {
          exif = parseTiff(bytes, scan.tiffStart)
        } catch (cause) {
          warnings.push(`eXIf chunk could not be read: ${messageOf(cause)}`)
        }
      } else if (Object.keys(scan.text).length === 0) {
        warnings.push("No PNG text or eXIf metadata was found.")
      }
    } else {
      return fail("Choose a JPEG or PNG image. Other formats do not carry EXIF in a readable container.")
    }

    width = width ?? exif.width
    height = height ?? exif.height
    receipt.format = format
    receipt.dimensions =
      width === undefined || height === undefined
        ? null
        : { width, height, megapixels: round((width * height) / 1_000_000, 2) }

    const metadata: Record<string, unknown> = {}
    if (exif.make !== undefined) metadata.make = exif.make
    if (exif.model !== undefined) metadata.model = exif.model
    if (exif.capturedAt !== undefined) metadata.capturedAt = exif.capturedAt
    if (exif.dateTime !== undefined) metadata.dateTime = exif.dateTime
    if (exif.orientation !== undefined) {
      metadata.orientation = `${exif.orientation} (${ORIENTATION_LABELS[exif.orientation] ?? "unknown"})`
    }
    if (exif.gps !== undefined) metadata.gps = exif.gps
    receipt.metadata = metadata

    if (pngText !== undefined) {
      receipt.pngText = pngText
      if (Object.keys(pngText).length === 0) warnings.push("No PNG text chunks were found.")
    }
    if (exif.gps?.latitude !== undefined || exif.gps?.longitude !== undefined) {
      warnings.push("GPS coordinates are embedded in this image. Use EXIF Wipe before sharing it.")
    }
    if (warnings.length > 0) receipt.warnings = warnings

    return { text: JSON.stringify(receipt, null, 2) }
  },
  "Inspected",
)

/* -------------------------------------------------------------------------- */
/* EXIF remover                                                              */
/* -------------------------------------------------------------------------- */

interface StripCounts {
  readonly app1: number
  readonly app2: number
  readonly com: number
  readonly text: number
  readonly exif: number
}

const emptyCounts = (): StripCounts => ({ app1: 0, app2: 0, com: 0, text: 0, exif: 0 })

const stripJpeg = (bytes: Uint8Array): { readonly bytes: Uint8Array; readonly counts: StripCounts } => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("This is not a JPEG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Array<Uint8Array> = [bytes.subarray(0, 2)]
  const counts = { ...emptyCounts() }
  let offset = 2

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error("This JPEG has an unexpected marker structure.")
    }
    const markerStart = offset
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    if (offset >= bytes.length) {
      parts.push(bytes.subarray(markerStart))
      break
    }
    const marker = bytes[offset] ?? 0
    offset += 1

    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(markerStart))
      break
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(markerStart, offset))
      continue
    }
    if (offset + 2 > bytes.length) {
      throw new Error("This JPEG ends inside a marker.")
    }
    const length = view.getUint16(offset, false)
    if (length < 2 || offset + length > bytes.length) {
      throw new Error("This JPEG has a damaged marker length.")
    }
    const end = offset + length
    if (marker === 0xe1) {
      counts.app1 += 1
    } else if (marker === 0xe2) {
      counts.app2 += 1
    } else if (marker === 0xfe) {
      counts.com += 1
    } else {
      parts.push(bytes.subarray(markerStart, end))
    }
    offset = end
  }

  return { bytes: concatBytes(...parts), counts }
}

const stripPng = (bytes: Uint8Array): { readonly bytes: Uint8Array; readonly counts: StripCounts } => {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (bytes.length < 8 || !signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error("This is not a PNG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Array<Uint8Array> = [bytes.subarray(0, 8)]
  const counts = { ...emptyCounts() }
  let offset = 8

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    )
    const end = offset + 12 + length
    if (end > bytes.length) throw new Error("This PNG ends inside a chunk.")
    if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      counts.text += 1
    } else if (type === "eXIf") {
      counts.exif += 1
    } else {
      parts.push(bytes.subarray(offset, end))
    }
    offset = end
    if (type === "IEND") break
  }
  if (offset < bytes.length) parts.push(bytes.subarray(offset))

  return { bytes: concatBytes(...parts), counts }
}

const cleanedName = (name: string): string => {
  const extension = fileExtension(name)
  if (extension.length === 0) return `${name}-clean`
  return `${name.slice(0, -extension.length)}-clean${extension}`
}

const exifRemover = defineTool(
  "exif-remover",
  async (input) => {
    const file = requireFile(input)
    const bytes = await readFileBytes(file)
    const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
    const isPng =
      bytes.length >= 8 &&
      bytes[0] === 137 &&
      bytes[1] === 80 &&
      bytes[2] === 78 &&
      bytes[3] === 71
    if (!isJpeg && !isPng) {
      return fail("Choose a JPEG or PNG image. Other containers are not handled by this tool.")
    }

    const result = isJpeg ? stripJpeg(bytes) : stripPng(bytes)
    const name = cleanedName(file.name)
    const mime = isJpeg ? "image/jpeg" : "image/png"
    const removed = isJpeg
      ? [
          `${result.counts.app1} APP1 (EXIF/XMP)`,
          `${result.counts.app2} APP2`,
          `${result.counts.com} COM`,
        ]
      : [`${result.counts.text} PNG text`, `${result.counts.exif} eXIf`]
    return {
      files: [makeFile(name, mime, [arrayBufferOf(result.bytes)])],
      text: [
        `Cleaned ${file.name} → ${name}`,
        `${formatBytes(file.size)} → ${formatBytes(result.bytes.length)}`,
        "",
        `Removed: ${removed.join(" · ")}`,
        "The image was not re-encoded. Pixels and compression data are untouched.",
      ].join("\n"),
    }
  },
  "Wiped",
)

/* -------------------------------------------------------------------------- */
/* JWT inspector                                                             */
/* -------------------------------------------------------------------------- */

const base64UrlToBytes = (value: string): Uint8Array => {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/")
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")
  return bytesFromBase64(padded)
}

const decodeJwtPart = (part: string, label: string): Record<string, unknown> => {
  let text: string
  try {
    text = new TextDecoder().decode(base64UrlToBytes(part))
  } catch {
    throw new Error(`The ${label} is not valid Base64URL.`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`The ${label} is not valid JSON.`)
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`The ${label} is not a JSON object.`)
  }
  return parsed as Record<string, unknown>
}

const claimNumber = (claims: Record<string, unknown>, key: string): number | undefined => {
  const value = claims[key]
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

const dateFromSeconds = (seconds: number | undefined): string | undefined => {
  if (seconds === undefined) return undefined
  const milliseconds = seconds * 1000
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > 8.64e15) return undefined
  return new Date(milliseconds).toISOString()
}

const jwtInspect = defineTextTool(
  "jwt-inspect",
  async (text, input) => {
    const token = requireText(input, "Paste a JWT first.").trim()
    const parts = token.split(".")
    if (parts.length !== 3) {
      return fail("A signed JWT has three parts separated by dots. This one does not.")
    }
    const [headerPart, payloadPart, signaturePart] = parts
    if (
      headerPart === undefined ||
      payloadPart === undefined ||
      signaturePart === undefined ||
      headerPart.length === 0 ||
      payloadPart.length === 0
    ) {
      return fail("The JWT is missing its header, payload, or signature.")
    }

    const header = decodeJwtPart(headerPart, "JWT header")
    const payload = decodeJwtPart(payloadPart, "JWT payload")
    const nowSeconds = Math.floor(Date.now() / 1000)
    const exp = claimNumber(payload, "exp")
    const iat = claimNumber(payload, "iat")
    const nbf = claimNumber(payload, "nbf")
    const expired = exp !== undefined && nowSeconds >= exp
    const notYetValid = nbf !== undefined && nowSeconds < nbf
    const status = expired ? "expired" : notYetValid ? "not yet valid" : exp === undefined ? "no expiry" : "valid"

    const algorithm = typeof header.alg === "string" ? header.alg : ""
    const secret = optionString(input, "secret", "")
    let signature: Record<string, unknown>
    if (secret.length === 0) {
      signature = {
        checked: false,
        reason: "Add an HMAC secret to check an HS256, HS384, or HS512 signature.",
      }
    } else if (algorithm !== "HS256" && algorithm !== "HS384" && algorithm !== "HS512") {
      signature = {
        checked: false,
        algorithm: algorithm || "missing",
        reason: "This tool verifies HMAC signatures only. The token uses another algorithm.",
      }
    } else {
      const hash = algorithm === "HS256" ? "SHA-256" : algorithm === "HS384" ? "SHA-384" : "SHA-512"
      try {
        const key = await cryptoApi().subtle.importKey(
          "raw",
          new TextEncoder().encode(secret),
          { name: "HMAC", hash },
          false,
          ["verify"],
        )
        const valid = await cryptoApi().subtle.verify(
          "HMAC",
          key,
          arrayBufferOf(base64UrlToBytes(signaturePart)),
          new TextEncoder().encode(`${headerPart}.${payloadPart}`),
        )
        signature = { checked: true, algorithm, valid }
      } catch {
        signature = { checked: true, algorithm, valid: false, reason: "The signature is not valid Base64URL." }
      }
    }

    const receipt = {
      header,
      payload,
      claims: {
        status,
        validNow: !expired && !notYetValid,
        expired,
        notYetValid,
        ...(dateFromSeconds(iat) === undefined ? {} : { issuedAt: dateFromSeconds(iat) }),
        ...(dateFromSeconds(nbf) === undefined ? {} : { notBefore: dateFromSeconds(nbf) }),
        ...(dateFromSeconds(exp) === undefined ? {} : { expiresAt: dateFromSeconds(exp) }),
        ...(exp === undefined ? {} : { secondsRemaining: exp - nowSeconds }),
        checkedAt: new Date(nowSeconds * 1000).toISOString(),
      },
      signature,
    }
    return JSON.stringify(receipt, null, 2)
  },
  "Inspected",
)

/* -------------------------------------------------------------------------- */
/* TOTP                                                                      */
/* -------------------------------------------------------------------------- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

const decodeBase32 = (value: string): Uint8Array => {
  const clean = value.replaceAll(/\s+/g, "").replaceAll("-", "").replace(/=+$/g, "").toUpperCase()
  if (clean.length === 0) throw new Error("The TOTP secret is empty.")
  const bytes: Array<number> = []
  let buffer = 0
  let bits = 0
  for (const character of clean) {
    const index = BASE32_ALPHABET.indexOf(character)
    if (index === -1) {
      throw new Error(`The TOTP secret contains "${character}", which is not Base32.`)
    }
    buffer = (buffer << 5) | index
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  if (bytes.length === 0) throw new Error("The TOTP secret is too short.")
  return Uint8Array.from(bytes)
}

interface TotpTarget {
  readonly secret: string
  readonly label?: string
  readonly issuer?: string
}

const parseTotpTarget = (value: string): TotpTarget => {
  const trimmed = value.trim()
  if (!trimmed.toLowerCase().startsWith("otpauth://")) return { secret: trimmed }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error("That otpauth link could not be parsed.")
  }
  if (url.protocol !== "otpauth:" || url.hostname.toLowerCase() !== "totp") {
    throw new Error("Only time-based otpauth://totp links are supported.")
  }
  const secret = url.searchParams.get("secret") ?? ""
  if (secret.length === 0) throw new Error("The otpauth link does not contain a secret.")
  let label: string | undefined
  try {
    label = decodeURIComponent(url.pathname.replace(/^\/+/, ""))
  } catch {
    label = undefined
  }
  const issuer = url.searchParams.get("issuer") ?? undefined
  return {
    secret,
    ...(label === undefined || label.length === 0 ? {} : { label }),
    ...(issuer === undefined ? {} : { issuer }),
  }
}

const totpAt = async (secret: Uint8Array, counter: bigint): Promise<string> => {
  const message = new Uint8Array(8)
  let value = counter
  for (let index = 7; index >= 0; index -= 1) {
    message[index] = Number(value & 0xffn)
    value >>= 8n
  }
  const key = await cryptoApi().subtle.importKey(
    "raw",
    arrayBufferOf(secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  )
  const digest = new Uint8Array(await cryptoApi().subtle.sign("HMAC", key, arrayBufferOf(message)))
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff)
  return String(binary % 1_000_000).padStart(6, "0")
}

const groupCode = (code: string): string => `${code.slice(0, 3)} ${code.slice(3)}`

const totpGenerator = defineGeneratorTool(
  "totp-generator",
  async (input) => {
    const target = parseTotpTarget(optionString(input, "secret", ""))
    const secret = decodeBase32(target.secret)
    const period = 30
    const nowSeconds = Math.floor(Date.now() / 1000)
    const counter = BigInt(Math.floor(nowSeconds / period))
    const current = await totpAt(secret, counter)
    const next = await totpAt(secret, counter + 1n)
    const remaining = period - (nowSeconds % period)
    return [
      `Current code: ${groupCode(current)}`,
      `Expires in ${remaining}s`,
      `Next code: ${groupCode(next)}`,
      "",
      ...(target.issuer === undefined ? [] : [`Issuer: ${target.issuer}`]),
      ...(target.label === undefined ? [] : [`Account: ${target.label}`]),
      "30-second window · SHA-1 · 6 digits · your device clock",
    ].join("\n")
  },
  "Ticked",
)

/* -------------------------------------------------------------------------- */
/* Text redactor                                                             */
/* -------------------------------------------------------------------------- */

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const CARD_PATTERN = /\b(?:\d[ -]?){12,18}\d\b/g
const PHONE_PATTERN = /(?<![\d])(?:\+?\d[\d\s().-]{5,18}\d)(?![\d])/g
const NAME_PATTERN =
  /\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?[ \t]+[A-Z][a-z'’-]+(?:[ \t]+[A-Z][a-z'’-]+)?\b|\b[A-Z][a-z'’-]+[ \t]+[A-Z][a-z'’-]+(?:[ \t]+[A-Z][a-z'’-]+)?\b/g

const NAME_STOPWORDS = new Set([
  "The", "This", "That", "These", "Those", "A", "An", "And", "But", "Or", "If",
  "When", "Where", "While", "With", "From", "Into", "Over", "Under", "After",
  "Before", "Every", "Each", "Some", "Any", "All", "No", "Not", "Our", "Your",
  "Their", "Its", "It", "We", "You", "They", "He", "She", "His", "Her", "Contact",
  "Email", "Phone", "Call", "Text", "File", "Image", "Password", "Passphrase",
  "Keep", "Make", "Use", "Open", "Close", "Run", "Copy", "Paste", "Add", "Remove",
  "Read", "Write", "Liteutils", "Signal", "Northstar", "Monday", "Tuesday",
  "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February",
  "March", "April", "May", "June", "July", "August", "September", "October",
  "November", "December",
])

const isCardPattern = (value: string): boolean => {
  const digits = value.replaceAll(/\D/g, "")
  return digits.length >= 13 && digits.length <= 19
}

const redactNames = (value: string): { readonly text: string; readonly count: number } => {
  let count = 0
  const text = value.replace(NAME_PATTERN, (match) => {
    const words = match.split(/[ \t]+/).filter((word) => word.length > 0)
    const titled = /^(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?$/i.test(words[0] ?? "")
    if (titled && words.length >= 2) {
      count += 1
      return "[name]"
    }
    let start = 0
    while (start < words.length - 1 && NAME_STOPWORDS.has(words[start] ?? "")) start += 1
    if (words.length - start < 2) return match
    count += 1
    const prefix = words.slice(0, start).join(" ")
    return prefix.length === 0 ? "[name]" : `${prefix} [name]`
  })
  return { text, count }
}

const textRedactor = defineTextTool(
  "text-redactor",
  (text, input) => {
    if (text.trim().length === 0) return fail("Paste the text you want to redact first.")
    const redactEmail = optionBoolean(input, "redactEmails", true)
    const redactPhone = optionBoolean(input, "redactPhones", true)
    const redactCard = optionBoolean(input, "redactCards", true)
    const redactName = optionBoolean(input, "redactNames", true)
    const counts = { email: 0, phone: 0, card: 0, name: 0 }
    let output = text

    if (redactEmail) {
      output = output.replace(EMAIL_PATTERN, () => {
        counts.email += 1
        return "[email]"
      })
    }
    if (redactCard) {
      output = output.replace(CARD_PATTERN, (match) => {
        if (!isCardPattern(match)) return match
        counts.card += 1
        return "[card]"
      })
    }
    if (redactPhone) {
      output = output.replace(PHONE_PATTERN, (match) => {
        const digits = match.replaceAll(/\D/g, "")
        if (digits.length < 7 || digits.length > 15) return match
        if (/^\d{4}-\d{2}-\d{2}$/.test(match)) return match
        if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(match)) return match
        counts.phone += 1
        return "[phone]"
      })
    }
    if (redactName) {
      const names = redactNames(output)
      output = names.text
      counts.name = names.count
    }

    const total = counts.email + counts.phone + counts.card + counts.name
    return [
      `Redacted ${total} ${total === 1 ? "match" : "matches"}`,
      `email ${counts.email} · phone ${counts.phone} · card ${counts.card} · name ${counts.name}`,
      "",
      output,
    ].join("\n")
  },
  "Redacted",
)

/* -------------------------------------------------------------------------- */
/* Registry                                                                  */
/* -------------------------------------------------------------------------- */

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "password-generator": passwordGenerator,
  "passphrase-generator": passphraseGenerator,
  "uuid-generator": uuidGenerator,
  "encrypt-text": encryptTextTool,
  "decrypt-text": decryptTextTool,
  "encrypt-file": encryptFileTool,
  "decrypt-file": decryptFileTool,
  "exif-viewer": exifViewer,
  "exif-remover": exifRemover,
  "jwt-inspect": jwtInspect,
  "totp-generator": totpGenerator,
  "text-redactor": textRedactor,
}
