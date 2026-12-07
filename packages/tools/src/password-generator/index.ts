import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { WORD_LIST } from "./words.ts"

const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWERCASE = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"
const HEX = "0123456789abcdef"
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~"
const AMBIGUOUS = new Set(["I", "l", "1", "O", "0", "o"])

const CHARSET_POOLS = {
  alphanumeric: `${UPPERCASE}${LOWERCASE}${DIGITS}`,
  lowercase: LOWERCASE,
  uppercase: UPPERCASE,
  digits: DIGITS,
  hex: HEX,
  base64: `${UPPERCASE}${LOWERCASE}${DIGITS}+/`,
  base64url: `${UPPERCASE}${LOWERCASE}${DIGITS}-_`,
} as const

const CHARSET_LABELS: Readonly<Record<keyof typeof CHARSET_POOLS, string>> = {
  alphanumeric: "Letters + digits",
  lowercase: "Lowercase letters",
  uppercase: "Uppercase letters",
  digits: "Digits",
  hex: "Hex (0-9a-f)",
  base64: "Base64 (A-Za-z0-9+/)",
  base64url: "Base64 URL-safe (A-Za-z0-9-_)",
}

const UINT32_RANGE = 0x1_0000_0000

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

const filterAmbiguous = (pool: string, exclude: boolean): string =>
  exclude
    ? Array.from(pool)
        .filter((character) => !AMBIGUOUS.has(character))
        .join("")
    : pool

const uint32 = (random: () => number): number => {
  const value = Math.floor(random() * UINT32_RANGE)
  return value >= UINT32_RANGE ? 0xffffffff : Math.max(0, value)
}

/**
 * Uniformly pick an index without the modulo bias of `floor(random() * max)`.
 * Rejection sampling uses whole 32-bit draws; a source stuck in the rejection
 * region for 128 draws falls back to a scaled draw so the call always returns.
 */
const randomIndex = (max: number, random: () => number): number => {
  if (!Number.isInteger(max) || max <= 1) return 0
  const limit = Math.floor(UINT32_RANGE / max) * max
  for (let attempt = 0; attempt < 128; attempt += 1) {
    const value = uint32(random)
    if (value < limit) return value % max
  }
  return Math.min(max - 1, Math.floor((uint32(random) / UINT32_RANGE) * max))
}

const strengthLabel = (bits: number): string => {
  if (bits >= 128) return "very strong"
  if (bits >= 80) return "strong"
  if (bits >= 60) return "good"
  if (bits >= 40) return "fair"
  return "weak"
}

const formatBits = (bits: number): string => `${(Math.round(bits * 10) / 10).toFixed(1)} bits`

export default defineCompute(meta, {
  compute: (values, ctx) => {
    if (values.mode === "charset") {
      const length = clamp(Math.trunc(values.length), 4, 256)
      const pool = CHARSET_POOLS[values.alphabet]
      const characters: Array<string> = []
      for (let index = 0; index < length; index += 1) {
        characters.push(pool.charAt(randomIndex(pool.length, ctx.random)))
      }
      const token = characters.join("")
      const bits = length * Math.log2(pool.length)

      return {
        primaryText: token,
        blocks: [
          B.text(token, { mono: true }),
          B.stats([
            ["Format", CHARSET_LABELS[values.alphabet]],
            ["Length", `${length} characters`],
            ["Alphabet", `${pool.length} symbols`],
            ["Entropy", `${formatBits(bits)} (${strengthLabel(bits)})`],
          ]),
          B.notice(
            "info",
            "Generated locally.",
            "Every symbol comes from the browser's cryptographic random source. Nothing is sent anywhere.",
          ),
        ],
      }
    }

    if (values.mode === "passphrase") {
      const count = clamp(Math.trunc(values.words), 2, 16)
      const words: Array<string> = []
      for (let index = 0; index < count; index += 1) {
        const word = WORD_LIST[randomIndex(WORD_LIST.length, ctx.random)] ?? "acorn"
        words.push(values.capitalize ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word)
      }
      const phrase = words.join(values.separator)
      const bits = count * Math.log2(WORD_LIST.length)

      return {
        primaryText: phrase,
        blocks: [
          B.text(phrase, { mono: true }),
          B.stats([
            ["Words", String(count)],
            ["Word list", `${WORD_LIST.length} words`],
            ["Entropy", `${formatBits(bits)} (${strengthLabel(bits)})`],
            [
              "Separator",
              values.separator.length === 0 ? "(none)" : JSON.stringify(values.separator),
            ],
            ["Style", values.capitalize ? "Capitalized" : "Lowercase"],
          ]),
          B.notice(
            "info",
            "Generated locally.",
            "The words come from the browser's cryptographic random source. Nothing is sent anywhere.",
          ),
        ],
      }
    }

    const length = clamp(Math.trunc(values.length), 4, 256)
    const groups: Array<string> = []
    const labels: Array<string> = []
    if (values.uppercase) {
      groups.push(filterAmbiguous(UPPERCASE, values.excludeAmbiguous))
      labels.push("uppercase")
    }
    if (values.lowercase) {
      groups.push(filterAmbiguous(LOWERCASE, values.excludeAmbiguous))
      labels.push("lowercase")
    }
    if (values.digits) {
      groups.push(filterAmbiguous(DIGITS, values.excludeAmbiguous))
      labels.push("digits")
    }
    if (values.symbols) {
      groups.push(SYMBOLS)
      labels.push("symbols")
    }

    const selected = groups.filter((group) => group.length > 0)
    if (selected.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Choose at least one character set.",
            "Turn on uppercase, lowercase, digits or symbols.",
          ),
        ],
      }
    }
    if (selected.length > length) {
      return {
        blocks: [
          B.notice(
            "error",
            "The password is too short.",
            "The length must cover every selected character set.",
          ),
        ],
      }
    }

    const pool = selected.join("")
    const characters: Array<string> = selected.map((group) =>
      group.charAt(randomIndex(group.length, ctx.random)),
    )
    while (characters.length < length) {
      characters.push(pool.charAt(randomIndex(pool.length, ctx.random)))
    }
    for (let index = characters.length - 1; index > 0; index -= 1) {
      const swapIndex = randomIndex(index + 1, ctx.random)
      const current = characters[index] ?? ""
      characters[index] = characters[swapIndex] ?? ""
      characters[swapIndex] = current
    }

    const password = characters.join("")
    const bits = length * Math.log2(pool.length)
    return {
      primaryText: password,
      blocks: [
        B.text(password, { mono: true }),
        B.stats([
          ["Length", `${length} characters`],
          ["Character sets", labels.join(", ")],
          ["Pool", `${pool.length} symbols`],
          ["Entropy", `${formatBits(bits)} (${strengthLabel(bits)})`],
        ]),
        B.notice(
          "info",
          "Generated locally.",
          "Every character comes from the browser's cryptographic random source. Nothing is sent anywhere.",
        ),
      ],
    }
  },
})
