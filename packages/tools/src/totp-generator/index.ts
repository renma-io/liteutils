import { B, defineCompute } from "@liteutils/toolkit"
import { utf8Bytes } from "../_shared/bytes.ts"
import { hmacBytes } from "../_shared/crypto.ts"
import { meta } from "./meta.ts"

const PERIOD_SECONDS = 30
const DIGITS = 6
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The TOTP code could not be generated."

const errorNotice = (cause: unknown) => ({
  blocks: [B.notice("error", messageOf(cause))],
})

const decodeBase32 = (value: string): Uint8Array => {
  const clean = value.replaceAll(/\s+/gu, "").replaceAll("-", "").replace(/=+$/u, "").toUpperCase()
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
    label = decodeURIComponent(url.pathname.replace(/^\/+/u, ""))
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

const counterBytes = (counter: bigint): Uint8Array => {
  const message = new Uint8Array(8)
  let value = counter
  for (let index = 7; index >= 0; index -= 1) {
    message[index] = Number(value & 0xffn)
    value >>= 8n
  }
  return message
}

/** Exact RFC 6238 profile: HMAC-SHA-1, dynamic truncation, six digits. */
const totpAt = (secret: Uint8Array, counter: bigint): string => {
  const digest = hmacBytes("SHA-1", secret, counterBytes(counter))
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff)
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0")
}

const groupCode = (code: string): string => `${code.slice(0, 3)} ${code.slice(3)}`

export default defineCompute(meta, {
  compute: (values, ctx) => {
    try {
      const target = parseTotpTarget(values.secret)
      const secret = decodeBase32(target.secret)
      const nowSeconds = Math.floor(ctx.now.getTime() / 1000)
      const counter = BigInt(Math.floor(nowSeconds / PERIOD_SECONDS))
      const current = totpAt(secret, counter)
      const next = totpAt(secret, counter + 1n)
      const remaining = PERIOD_SECONDS - (nowSeconds % PERIOD_SECONDS)
      const grouped = groupCode(current)

      return {
        primaryText: grouped,
        blocks: [
          B.metric("Current code", grouped, {
            caption: `Expires in ${remaining}s`,
          }),
          B.stats([
            ["Next code", groupCode(next)],
            ["Window", `${PERIOD_SECONDS} seconds`],
            ["Algorithm", "SHA-1 · 6 digits"],
            ...(target.issuer === undefined ? [] : [["Issuer", target.issuer] as const]),
            ...(target.label === undefined ? [] : [["Account", target.label] as const]),
            ["Clock", "Your device clock"],
          ]),
          B.notice(
            "info",
            "Generated offline.",
            "The secret and your device clock are combined in this tab. Nothing is sent anywhere.",
          ),
        ],
      }
    } catch (cause) {
      return errorNotice(cause)
    }
  },
})
