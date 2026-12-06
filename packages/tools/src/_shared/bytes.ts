/**
 * Byte and text encoding helpers shared by the local-only tools.
 *
 * Everything here is pure JavaScript: no `Buffer`, `btoa`/`atob`, DOM or
 * Node-only APIs. That keeps the helpers usable during prerender, in a worker
 * and in the browser, and makes the Base64 output byte-for-byte identical to
 * the frozen legacy implementation.
 */

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

const base64Character = (value: number): string => BASE64_ALPHABET.charAt(value)

const base64Value = (character: string): number => BASE64_ALPHABET.indexOf(character)

const asciiWhitespace = /[\t\n\f\r ]/gu

const invalidBase64 = (): never => {
  throw new Error("The value is not valid Base64.")
}

export const utf8Bytes = (value: string): Uint8Array => new TextEncoder().encode(value)

export const utf8Text = (value: Uint8Array): string => new TextDecoder().decode(value)

export const concatBytes = (...parts: ReadonlyArray<Uint8Array>): Uint8Array => {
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
export const arrayBufferOf = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

export const base64FromBytes = (bytes: Uint8Array): string => {
  let result = ""
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0
    const second = bytes[index + 1]
    const third = bytes[index + 2]
    const a = first >> 2
    const b = ((first & 0x03) << 4) | ((second ?? 0) >> 4)
    const c = second === undefined ? -1 : ((second & 0x0f) << 2) | ((third ?? 0) >> 6)
    const d = third === undefined ? -1 : third & 0x3f
    result += base64Character(a) + base64Character(b)
    result += c === -1 ? "=" : base64Character(c)
    result += d === -1 ? "=" : base64Character(d)
  }
  return result
}

/**
 * Decode standard Base64. ASCII whitespace is ignored, missing padding is
 * accepted and URL-safe characters are rejected (use `bytesFromBase64Url` for
 * JWT-style values).
 */
export const bytesFromBase64 = (value: string): Uint8Array => {
  const compact = value.replace(asciiWhitespace, "")
  if (compact.length === 0) return new Uint8Array()

  const padding = compact.endsWith("==") ? 2 : compact.endsWith("=") ? 1 : 0
  const data = padding === 0 ? compact : compact.slice(0, -padding)
  if (data.includes("=")) invalidBase64()
  if (data.length % 4 === 1) invalidBase64()
  if (padding > 0 && compact.length % 4 !== 0) invalidBase64()

  for (const character of data) {
    if (base64Value(character) === -1) invalidBase64()
  }

  const output = new Uint8Array(Math.floor((data.length * 3) / 4))
  let outputIndex = 0
  for (let index = 0; index < data.length; index += 4) {
    const first = base64Value(data.charAt(index))
    const second = base64Value(data.charAt(index + 1))
    const third = base64Value(data.charAt(index + 2))
    const fourth = base64Value(data.charAt(index + 3))
    if (first === -1 || second === -1) invalidBase64()
    if (third === -1 && index + 2 < data.length) invalidBase64()
    if (fourth === -1 && index + 3 < data.length) invalidBase64()

    const a = (first << 2) | (second >> 4)
    const b = ((second & 0x0f) << 4) | ((third === -1 ? 0 : third) >> 2)
    const c = ((third & 0x03) << 6) | (fourth === -1 ? 0 : fourth)
    if (outputIndex < output.length) output[outputIndex++] = a
    if (outputIndex < output.length) output[outputIndex++] = b
    if (outputIndex < output.length) output[outputIndex++] = c
  }
  return output
}

export const base64UrlFromBytes = (bytes: Uint8Array): string =>
  base64FromBytes(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")

export const bytesFromBase64Url = (value: string): Uint8Array => {
  if (!/^[A-Za-z0-9_-]*={0,2}$/u.test(value)) invalidBase64()
  const standard = value.replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/u, "")
  return bytesFromBase64(standard)
}

const hexCharacter = (value: number): string => value.toString(16).padStart(2, "0")

export const hexFromBytes = (bytes: Uint8Array): string => {
  let result = ""
  for (const byte of bytes) result += hexCharacter(byte)
  return result
}

export const bytesFromHex = (value: string): Uint8Array => {
  const hex = value.trim()
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/iu.test(hex)) {
    throw new Error("The value is not valid hexadecimal.")
  }
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}
