/**
 * Strict, local text codecs for the encoding-converter implementation.
 *
 * Every byte-oriented codec works on UTF-8 bytes through the shared helpers in
 * `_shared/bytes.ts`. The decoders are deliberately strict: they reject
 * characters outside the codec's alphabet, impossible lengths, non-canonical
 * Base32 trailers, surrogate code points and byte sequences that are not valid
 * UTF-8. A caller turns a thrown `ConversionError` into a notice; nothing here
 * touches the DOM, Node or a network.
 */
import { bytesFromHex, hexFromBytes, utf8Bytes } from "../_shared/bytes.ts"

export const CODEC_VALUES = [
  "decimal",
  "base32",
  "binary",
  "codepoints",
  "hex",
  "morse",
  "octal",
  "rot13",
  "unicode-escape",
] as const

export type Codec = (typeof CODEC_VALUES)[number]
export type Direction = "encode" | "decode"
export type Mode = "convert" | "inspect"

export const CODEC_LABELS: Readonly<Record<Codec, string>> = {
  decimal: "ASCII codes",
  base32: "Base32",
  binary: "Binary",
  codepoints: "Unicode code points",
  hex: "Hexadecimal",
  morse: "Morse code",
  octal: "Octal",
  rot13: "ROT13",
  "unicode-escape": "Unicode escapes",
}

export class ConversionError extends Error {
  override readonly name = "ConversionError"
}

const fail = (message: string): never => {
  throw new ConversionError(message)
}

const isHighSurrogate = (value: number): boolean => value >= 0xd800 && value <= 0xdbff
const isLowSurrogate = (value: number): boolean => value >= 0xdc00 && value <= 0xdfff
const isSurrogate = (value: number): boolean => value >= 0xd800 && value <= 0xdfff

/** Reject ill-formed UTF-16 so a lone surrogate never becomes U+FFFD silently. */
export const assertWellFormed = (value: string): void => {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index)
    if (isHighSurrogate(unit)) {
      const next = value.charCodeAt(index + 1)
      if (!isLowSurrogate(next)) {
        fail(
          `The text contains a lone high surrogate (U+${unit.toString(16).toUpperCase().padStart(4, "0")}) at position ${index + 1}.`,
        )
      }
      index += 1
    } else if (isLowSurrogate(unit)) {
      fail(
        `The text contains a lone low surrogate (U+${unit.toString(16).toUpperCase().padStart(4, "0")}) at position ${index + 1}.`,
      )
    }
  }
}

const strictUtf8Bytes = (value: string): Uint8Array => {
  assertWellFormed(value)
  return utf8Bytes(value)
}

const strictUtf8Text = (bytes: Uint8Array): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return fail(
      `The bytes decode to ${bytes.byteLength} bytes, but those bytes are not valid UTF-8 text.`,
    )
  }
}

const codePointCount = (value: string): number => Array.from(value).length

const joinNumeric = (values: ReadonlyArray<number>, radix: number, width = 0): string =>
  values.map((value) => value.toString(radix).padStart(width, "0")).join(" ")

const parseNumericToken = (token: string, radix: number): number => {
  if (!/^[0-9a-z]+$/iu.test(token)) {
    fail(`"${token}" is not a valid ${radix === 8 ? "octal" : "numeric"} value.`)
  }
  const parsed = Number.parseInt(token, radix)
  if (!Number.isSafeInteger(parsed)) fail(`"${token}" is too large to convert.`)
  return parsed
}

/* -------------------------------------------------------------------------- */
/* ASCII                                                                      */
/* -------------------------------------------------------------------------- */

const encodeAscii = (value: string): string => {
  const codes: Array<number> = []
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0
    if (codePoint > 0x7f) {
      fail(
        `"${character}" is U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}. ASCII only covers code points 0–127; use Unicode code points for this text.`,
      )
    }
    codes.push(codePoint)
  }
  return joinNumeric(codes, 10)
}

const decodeAscii = (value: string): string => {
  const tokens = value.trim().split(/[\s,]+/u)
  if (tokens.length === 0 || tokens[0] === "") fail("Enter at least one ASCII code.")
  let output = ""
  for (const token of tokens) {
    if (token.length === 0) continue
    const hex = /^(?:0x|\\x)?([0-9a-f]+)$/iu.exec(token)
    const decimal = /^\d+$/u.exec(token)
    const code =
      hex !== null && /^(?:0x|\\x)/iu.test(token)
        ? Number.parseInt(hex[1] ?? "", 16)
        : decimal !== null
          ? Number.parseInt(token, 10)
          : fail(`"${token}" is not a decimal ASCII code. Use values from 0 to 127.`)
    if (code > 0x7f) {
      fail(
        `"${token}" is outside ASCII. Use a value from 0 to 127, or the Unicode code point converter.`,
      )
    }
    output += String.fromCharCode(code)
  }
  return output
}

/* -------------------------------------------------------------------------- */
/* Binary                                                                     */
/* -------------------------------------------------------------------------- */

const encodeBinary = (value: string): string =>
  joinNumeric(Array.from(strictUtf8Bytes(value)), 2, 8)

const decodeBinary = (value: string): string => {
  const compact = value
    .replace(/[\s,_:]/gu, "")
    .replace(/0b/giu, "")
    .replace(/\\b/giu, "")
  if (compact.length === 0) fail("Enter at least one binary byte.")
  if (!/^[01]+$/u.test(compact)) {
    const invalid = Array.from(compact).find((character) => character !== "0" && character !== "1")
    fail(`"${invalid ?? compact}" is not a binary digit. Use only 0 and 1.`)
  }
  if (compact.length % 8 !== 0) {
    fail(
      `A binary byte needs eight digits, but the input has ${compact.length}. Group the bits in eights or separate bytes with spaces.`,
    )
  }
  const bytes = new Uint8Array(compact.length / 8)
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(compact.slice(index * 8, index * 8 + 8), 2)
  }
  return strictUtf8Text(bytes)
}

/* -------------------------------------------------------------------------- */
/* Octal                                                                      */
/* -------------------------------------------------------------------------- */

const encodeOctal = (value: string): string => joinNumeric(Array.from(strictUtf8Bytes(value)), 8, 3)

const decodeOctal = (value: string): string => {
  const cleaned = value.trim().replace(/0o/giu, "").replace(/\\o/giu, "")
  if (cleaned.length === 0) fail("Enter at least one octal byte.")
  if (!/^[0-7\s,_;:]+$/u.test(cleaned)) {
    const invalid = Array.from(cleaned).find((character) => !/[0-7\s,_;:]/u.test(character))
    fail(`"${invalid ?? cleaned}" is not an octal digit. Use values from 0 to 7.`)
  }
  const separated = /[\s,_;:]/u.test(cleaned)
  const tokens = separated
    ? cleaned.split(/[\s,_;:]+/u).filter((token) => token.length > 0)
    : cleaned.length <= 3
      ? [cleaned]
      : cleaned.length % 3 === 0
        ? Array.from({ length: cleaned.length / 3 }, (_, index) =>
            cleaned.slice(index * 3, index * 3 + 3),
          )
        : fail(
            `An octal byte needs one to three digits, but "${cleaned}" has ${cleaned.length}. Separate bytes with spaces.`,
          )
  if (tokens.length === 0) fail("Enter at least one octal byte.")
  const bytes = new Uint8Array(tokens.length)
  for (const [index, token] of tokens.entries()) {
    const parsed = parseNumericToken(token, 8)
    if (token.length > 3 || parsed > 0xff) {
      fail(`"${token}" is larger than one byte. Octal bytes stop at 377.`)
    }
    bytes[index] = parsed
  }
  return strictUtf8Text(bytes)
}

/* -------------------------------------------------------------------------- */
/* Hexadecimal                                                                */
/* -------------------------------------------------------------------------- */

const encodeHex = (value: string): string => {
  const hex = hexFromBytes(strictUtf8Bytes(value))
  const pairs: Array<string> = []
  for (let index = 0; index < hex.length; index += 2) pairs.push(hex.slice(index, index + 2))
  return pairs.join(" ")
}

const decodeHex = (value: string): string => {
  const compact = value
    .replace(/[\s,:_-]/gu, "")
    .replace(/0x/giu, "")
    .replace(/\\x/giu, "")
  if (compact.length === 0) fail("Enter at least one hexadecimal byte.")
  let bytes: Uint8Array
  try {
    bytes = bytesFromHex(compact)
    return strictUtf8Text(bytes)
  } catch (cause) {
    if (cause instanceof ConversionError) throw cause
    return fail(
      `"${value.trim()}" is not valid hexadecimal. Use pairs of digits from 00 to ff, with optional spaces or 0x prefixes.`,
    )
  }
}

/* -------------------------------------------------------------------------- */
/* Base32 (RFC 4648)                                                          */
/* -------------------------------------------------------------------------- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const BASE32_REMAINDERS = new Set([0, 2, 4, 5, 7])

const encodeBase32 = (value: string): string => {
  const bytes = strictUtf8Bytes(value)
  let result = ""
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      result += BASE32_ALPHABET.charAt((buffer >>> bits) & 0x1f)
    }
    buffer &= (1 << bits) - 1
  }
  if (bits > 0) result += BASE32_ALPHABET.charAt((buffer << (5 - bits)) & 0x1f)
  while (result.length % 8 !== 0) result += "="
  return result
}

const decodeBase32 = (value: string): string => {
  const upper = value.replace(/\s+/gu, "").toUpperCase()
  if (upper.length === 0) fail("Enter a Base32 value.")
  if (!/^[A-Z2-7]*={0,6}$/u.test(upper)) {
    fail("This is not valid Base32. Use A–Z and 2–7, with padding only at the end.")
  }
  const padding = upper.length - upper.replace(/=+$/u, "").length
  const data = padding === 0 ? upper : upper.slice(0, -padding)
  if (!BASE32_REMAINDERS.has(data.length % 8)) {
    fail(`This Base32 value has an impossible length (${data.length} characters).`)
  }
  if (padding > 0) {
    const expected = data.length % 8 === 0 ? 0 : 8 - (data.length % 8)
    if (upper.length % 8 !== 0 || padding !== expected) {
      fail("This Base32 value has the wrong padding.")
    }
  }
  const bytes: Array<number> = []
  let buffer = 0
  let bits = 0
  for (const character of data) {
    const digit = BASE32_ALPHABET.indexOf(character)
    if (digit === -1) fail(`"${character}" is not a Base32 character.`)
    buffer = (buffer << 5) | digit
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >>> bits) & 0xff)
    }
    buffer &= (1 << bits) - 1
  }
  if (bits > 0 && buffer !== 0) {
    fail("This Base32 value has non-zero trailing bits, so it is not canonical.")
  }
  return strictUtf8Text(Uint8Array.from(bytes))
}

/* -------------------------------------------------------------------------- */
/* Unicode code points                                                        */
/* -------------------------------------------------------------------------- */

const encodeCodePoints = (value: string): string => {
  assertWellFormed(value)
  return joinNumeric(
    Array.from(value, (character) => character.codePointAt(0) ?? 0),
    10,
  )
}

const decodeCodePoints = (value: string): string => {
  const tokens = value.trim().split(/[\s,]+/u)
  if (tokens.length === 0 || tokens[0] === "") fail("Enter at least one Unicode code point.")
  let output = ""
  for (const token of tokens) {
    if (token.length === 0) continue
    const codePoint =
      /^U\+[0-9a-f]{1,6}$/iu.test(token) || /^0x[0-9a-f]{1,6}$/iu.test(token)
        ? Number.parseInt(token.slice(2), 16)
        : /^\d+$/u.test(token)
          ? Number.parseInt(token, 10)
          : fail(`"${token}" is not a decimal code point or a U+ hexadecimal value.`)
    if (!Number.isSafeInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
      fail(`"${token}" is outside the Unicode range (0–1114111).`)
    }
    if (isSurrogate(codePoint)) {
      fail(
        `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")} is a surrogate, not a character.`,
      )
    }
    output += String.fromCodePoint(codePoint)
  }
  return output
}

/* -------------------------------------------------------------------------- */
/* Unicode escapes                                                            */
/* -------------------------------------------------------------------------- */

const hexUnit = (value: number): string => value.toString(16).toUpperCase().padStart(4, "0")

const escapeCodePoint = (codePoint: number): string => {
  if (codePoint <= 0xffff) return `\\u${hexUnit(codePoint)}`
  const adjusted = codePoint - 0x10000
  return `\\u${hexUnit(0xd800 + (adjusted >> 10))}\\u${hexUnit(0xdc00 + (adjusted & 0x3ff))}`
}

const escapeUnicodeText = (value: string): string => {
  assertWellFormed(value)
  let output = ""
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0
    if (codePoint >= 0x20 && codePoint <= 0x7e) {
      output += character === "\\" ? "\\\\" : character
      continue
    }
    switch (codePoint) {
      case 0:
        output += "\\0"
        break
      case 8:
        output += "\\b"
        break
      case 9:
        output += "\\t"
        break
      case 10:
        output += "\\n"
        break
      case 11:
        output += "\\v"
        break
      case 12:
        output += "\\f"
        break
      case 13:
        output += "\\r"
        break
      default:
        output += escapeCodePoint(codePoint)
    }
  }
  return output
}

const parseHexDigits = (digits: string, length: number, label: string): number => {
  if (digits.length !== length || !/^[0-9a-f]+$/iu.test(digits)) {
    fail(`${label} needs ${length} hexadecimal digits.`)
  }
  return Number.parseInt(digits, 16)
}

const decodeUnicodeText = (value: string): string => {
  let output = ""
  for (let index = 0; index < value.length; index += 1) {
    const character = value.charAt(index)
    if (character !== "\\") {
      output += character
      continue
    }
    index += 1
    if (index >= value.length) fail("The text ends with a backslash that escapes nothing.")
    const escaped = value.charAt(index)
    switch (escaped) {
      case "\\":
        output += "\\"
        break
      case "'":
        output += "'"
        break
      case '"':
        output += '"'
        break
      case "n":
        output += "\n"
        break
      case "r":
        output += "\r"
        break
      case "t":
        output += "\t"
        break
      case "b":
        output += "\b"
        break
      case "f":
        output += "\f"
        break
      case "v":
        output += "\v"
        break
      case "0":
        output += "\0"
        break
      case "x": {
        const digits = value.slice(index + 1, index + 3)
        output += String.fromCharCode(parseHexDigits(digits, 2, "\\x escape"))
        index += 2
        break
      }
      case "u": {
        if (value.charAt(index + 1) === "{") {
          const close = value.indexOf("}", index + 2)
          if (close === -1) fail("A \\u{…} escape has no closing brace.")
          const digits = value.slice(index + 2, close)
          if (!/^[0-9a-f]{1,6}$/iu.test(digits)) {
            fail(`"${digits}" is not a 1–6 digit hexadecimal code point.`)
          }
          const codePoint = Number.parseInt(digits, 16)
          if (codePoint > 0x10ffff || isSurrogate(codePoint)) {
            fail(`U+${digits.toUpperCase()} is not a Unicode scalar value.`)
          }
          output += String.fromCodePoint(codePoint)
          index = close
          break
        }
        const digits = value.slice(index + 1, index + 5)
        const unit = parseHexDigits(digits, 4, "\\u escape")
        index += 4
        if (isHighSurrogate(unit)) {
          const nextPrefix = value.slice(index + 1, index + 3)
          if (nextPrefix === "\\u") {
            const low = parseHexDigits(value.slice(index + 3, index + 7), 4, "\\u escape")
            if (!isLowSurrogate(low)) {
              fail("A high surrogate in a \\u escape must be followed by a low surrogate.")
            }
            output += String.fromCharCode(unit, low)
            index += 6
          } else {
            fail(
              `U+${unit.toString(16).toUpperCase().padStart(4, "0")} is a lone surrogate, not a character.`,
            )
          }
        } else if (isLowSurrogate(unit)) {
          fail(
            `U+${unit.toString(16).toUpperCase().padStart(4, "0")} is a lone surrogate, not a character.`,
          )
        } else {
          output += String.fromCharCode(unit)
        }
        break
      }
      default:
        fail(`"\\${escaped}" is not a supported Unicode escape.`)
    }
  }
  assertWellFormed(output)
  return output
}

/* -------------------------------------------------------------------------- */
/* Morse                                                                      */
/* -------------------------------------------------------------------------- */

const MORSE_BY_CHARACTER: Readonly<Record<string, string>> = {
  A: ".-",
  B: "-...",
  C: "-.-.",
  D: "-..",
  E: ".",
  F: "..-.",
  G: "--.",
  H: "....",
  I: "..",
  J: ".---",
  K: "-.-",
  L: ".-..",
  M: "--",
  N: "-.",
  O: "---",
  P: ".--.",
  Q: "--.-",
  R: ".-.",
  S: "...",
  T: "-",
  U: "..-",
  V: "...-",
  W: ".--",
  X: "-..-",
  Y: "-.--",
  Z: "--..",
  "0": "-----",
  "1": ".----",
  "2": "..---",
  "3": "...--",
  "4": "....-",
  "5": ".....",
  "6": "-....",
  "7": "--...",
  "8": "---..",
  "9": "----.",
  ".": ".-.-.-",
  ",": "--..--",
  "?": "..--..",
  "'": ".----.",
  "!": "-.-.--",
  "/": "-..-.",
  "(": "-.--.",
  ")": "-.--.-",
  "&": ".-...",
  ":": "---...",
  ";": "-.-.-.",
  "=": "-...-",
  "+": ".-.-.",
  "-": "-....-",
  _: "..--.-",
  '"': ".-..-.",
  $: "...-..-",
  "@": ".--.-.",
}

const CHARACTER_BY_MORSE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(MORSE_BY_CHARACTER).map(([character, code]) => [code, character]),
)

const encodeMorse = (value: string): string => {
  const words = value.trim().split(/\s+/u)
  if (words.length === 0 || words[0] === "") fail("Enter text to convert to Morse code.")
  return words
    .map((word) =>
      Array.from(word)
        .map((character) => {
          const code = MORSE_BY_CHARACTER[character.toUpperCase()]
          if (code === undefined) {
            fail(`"${character}" cannot be written in Morse code.`)
          }
          return code
        })
        .join(" "),
    )
    .join(" / ")
}

const decodeMorse = (value: string): string => {
  const normalized = value
    .trim()
    .replace(/\r\n?/gu, "\n")
    .replace(/\|/gu, "/")
    .replace(/[ \t]*\/[ \t]*/gu, " / ")
    .replace(/[ \t]{3,}/gu, " / ")
    .replace(/\n+/gu, " / ")
  if (normalized.length === 0) fail("Enter Morse code with dots and dashes.")
  const words = normalized
    .split(" / ")
    .map((word) => word.trim())
    .filter((word) => word.length > 0)
  if (words.length === 0) fail("Enter Morse code with dots and dashes.")
  return words
    .map((word) =>
      word
        .split(/[ \t]+/u)
        .filter((code) => code.length > 0)
        .map((code) => {
          const character = CHARACTER_BY_MORSE[code]
          if (character === undefined) {
            fail(`"${code}" is not a Morse code for a supported character.`)
          }
          return character
        })
        .join(""),
    )
    .join(" ")
}

/* -------------------------------------------------------------------------- */
/* ROT13                                                                      */
/* -------------------------------------------------------------------------- */

const rot13 = (value: string): string =>
  value.replace(/[A-Za-z]/gu, (character) => {
    const code = character.charCodeAt(0)
    const base = code >= 0x61 ? 0x61 : 0x41
    return String.fromCharCode(base + ((code - base + 13) % 26))
  })

/* -------------------------------------------------------------------------- */
/* Public conversion entry points                                             */
/* -------------------------------------------------------------------------- */

export const encodeText = (codec: Codec, value: string): string => {
  switch (codec) {
    case "decimal":
      return encodeAscii(value)
    case "base32":
      return encodeBase32(value)
    case "binary":
      return encodeBinary(value)
    case "codepoints":
      return encodeCodePoints(value)
    case "hex":
      return encodeHex(value)
    case "morse":
      return encodeMorse(value)
    case "octal":
      return encodeOctal(value)
    case "rot13":
      return rot13(value)
    case "unicode-escape":
      return escapeUnicodeText(value)
    default:
      return fail(`Unsupported encoding "${String(codec)}".`)
  }
}

export const decodeText = (codec: Codec, value: string): string => {
  switch (codec) {
    case "decimal":
      return decodeAscii(value)
    case "base32":
      return decodeBase32(value)
    case "binary":
      return decodeBinary(value)
    case "codepoints":
      return decodeCodePoints(value)
    case "hex":
      return decodeHex(value)
    case "morse":
      return decodeMorse(value)
    case "octal":
      return decodeOctal(value)
    case "rot13":
      return rot13(value)
    case "unicode-escape":
      return decodeUnicodeText(value)
    default:
      return fail(`Unsupported encoding "${String(codec)}".`)
  }
}

/* -------------------------------------------------------------------------- */
/* Inspector                                                                  */
/* -------------------------------------------------------------------------- */

export interface InspectionRow {
  readonly character: string
  readonly codePoint: string
  readonly decimal: string
  readonly utf8: string
  readonly escape: string
  readonly utf16: string
}

export interface Inspection {
  readonly rows: ReadonlyArray<InspectionRow>
  readonly codePoints: number
  readonly utf16Units: number
  readonly utf8Bytes: number
  readonly loneSurrogates: number
}

const DISPLAY_NAMES: Readonly<Record<number, string>> = {
  0: "NUL",
  7: "bell",
  8: "backspace",
  9: "tab",
  10: "line feed",
  11: "vertical tab",
  12: "form feed",
  13: "carriage return",
  27: "escape",
  32: "space",
  127: "delete",
}

const displayCharacter = (character: string, codePoint: number): string =>
  DISPLAY_NAMES[codePoint] ?? character

const escapeForInspector = (character: string, codePoint: number, lone: boolean): string => {
  if (lone) return `\\u${hexUnit(codePoint)}`
  if (codePoint >= 0x20 && codePoint <= 0x7e) {
    return character === "\\" ? "\\\\" : character
  }
  switch (codePoint) {
    case 0:
      return "\\0"
    case 8:
      return "\\b"
    case 9:
      return "\\t"
    case 10:
      return "\\n"
    case 11:
      return "\\v"
    case 12:
      return "\\f"
    case 13:
      return "\\r"
    default:
      return escapeCodePoint(codePoint)
  }
}

const utf16Units = (character: string, codePoint: number): string => {
  if (character.length === 2) {
    return `${hexUnit(character.charCodeAt(0))} ${hexUnit(character.charCodeAt(1))}`
  }
  return hexUnit(codePoint)
}

const utf8Display = (character: string): string => {
  const hex = hexFromBytes(utf8Bytes(character)).toUpperCase()
  const pairs: Array<string> = []
  for (let index = 0; index < hex.length; index += 2) pairs.push(hex.slice(index, index + 2))
  return pairs.join(" ")
}

export const inspectText = (value: string): Inspection => {
  const rows: Array<InspectionRow> = []
  let utf8ByteCount = 0
  let loneSurrogates = 0
  for (let index = 0; index < value.length; ) {
    const first = value.charCodeAt(index)
    if (isHighSurrogate(first)) {
      const second = value.charCodeAt(index + 1)
      if (isLowSurrogate(second)) {
        const character = value.slice(index, index + 2)
        const codePoint = 0x10000 + ((first - 0xd800) << 10) + (second - 0xdc00)
        rows.push({
          character: displayCharacter(character, codePoint),
          codePoint: `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`,
          decimal: String(codePoint),
          utf8: utf8Display(character),
          escape: escapeForInspector(character, codePoint, false),
          utf16: utf16Units(character, codePoint),
        })
        utf8ByteCount += 4
        index += 2
        continue
      }
      loneSurrogates += 1
      rows.push({
        character: `\\u${hexUnit(first)}`,
        codePoint: `U+${first.toString(16).toUpperCase().padStart(4, "0")}`,
        decimal: String(first),
        utf8: "invalid",
        escape: escapeForInspector(value.charAt(index), first, true),
        utf16: hexUnit(first),
      })
      index += 1
      continue
    }
    if (isLowSurrogate(first)) {
      loneSurrogates += 1
      rows.push({
        character: `\\u${hexUnit(first)}`,
        codePoint: `U+${first.toString(16).toUpperCase().padStart(4, "0")}`,
        decimal: String(first),
        utf8: "invalid",
        escape: escapeForInspector(value.charAt(index), first, true),
        utf16: hexUnit(first),
      })
      index += 1
      continue
    }
    const character = value.charAt(index)
    const bytes = utf8Bytes(character)
    rows.push({
      character: displayCharacter(character, first),
      codePoint: `U+${first.toString(16).toUpperCase().padStart(4, "0")}`,
      decimal: String(first),
      utf8: utf8Display(character),
      escape: escapeForInspector(character, first, false),
      utf16: utf16Units(character, first),
    })
    utf8ByteCount += bytes.byteLength
    index += 1
  }
  return {
    rows,
    codePoints: rows.length,
    utf16Units: value.length,
    utf8Bytes: utf8ByteCount,
    loneSurrogates,
  }
}

export const countText = (
  value: string,
): { readonly characters: number; readonly utf8Bytes: number } => ({
  characters: codePointCount(value),
  utf8Bytes: utf8Bytes(value).byteLength,
})
