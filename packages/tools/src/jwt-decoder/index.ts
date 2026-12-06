import { B, defineCompute } from "@liteutils/toolkit"
import { bytesFromBase64Url, utf8Bytes, utf8Text } from "../_shared/bytes.ts"
import { verifyHmac, type HashAlgorithm } from "../_shared/crypto.ts"
import { meta } from "./meta.ts"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The token could not be read."

const errorNotice = (cause: unknown) => ({
  blocks: [B.notice("error", messageOf(cause))],
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const HMAC_ALGORITHMS: Readonly<Record<string, HashAlgorithm>> = {
  HS256: "SHA-256",
  HS384: "SHA-384",
  HS512: "SHA-512",
}

const fatalText = (bytes: Uint8Array): string =>
  new TextDecoder("utf-8", { fatal: true }).decode(bytes)

const algorithmOf = (header: Record<string, unknown>): string =>
  typeof header["alg"] === "string" ? header["alg"] : ""

const dateFromClaim = (value: unknown): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const date = new Date(value * 1000)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const claimLine = (name: string, value: unknown, nowSeconds: number): string | null => {
  const date = dateFromClaim(value)
  if (date === null) return null
  let note = ""
  if (name === "exp" && typeof value === "number") {
    note = value <= nowSeconds ? " · expired" : " · still valid"
  } else if (name === "nbf" && typeof value === "number") {
    note = value > nowSeconds ? " · not active yet" : " · active"
  } else if (name === "iat" && typeof value === "number") {
    note = value > nowSeconds ? " · issued in the future" : ""
  }
  return `  ${name}  ${String(value)} · ${date}${note}`
}

/* -------------------------------------------------------------------------- */
/* Token Peek: decode the header and payload, then print the old receipt.     */
/* -------------------------------------------------------------------------- */

const decoderPart = (part: string, label: string): Record<string, unknown> => {
  let bytes: Uint8Array
  try {
    bytes = bytesFromBase64Url(part)
  } catch (cause) {
    throw new Error(`The token contains invalid Base64URL data. ${messageOf(cause)}`, { cause })
  }
  let decoded: string
  try {
    decoded = fatalText(bytes)
  } catch (cause) {
    throw new Error(`The JWT ${label} is not valid UTF-8.`, { cause })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(decoded)
  } catch (cause) {
    throw new Error(`The JWT ${label} is not valid JSON. ${messageOf(cause)}`, { cause })
  }
  if (!isRecord(parsed)) throw new Error(`The JWT ${label} must be a JSON object.`)
  return parsed
}

const decoderSignature = (
  header: Record<string, unknown>,
  token: string,
  secret: string,
): string => {
  const algorithm = algorithmOf(header)
  const hash = HMAC_ALGORITHMS[algorithm]
  if (hash === undefined) {
    return `not checked · ${algorithm.length > 0 ? algorithm : "missing alg"} is not an HMAC algorithm`
  }
  const parts = token.split(".")
  const signaturePart = parts[2] ?? ""
  const [headerPart, payloadPart] = parts
  if (headerPart === undefined || payloadPart === undefined) return "not checked · malformed token"
  try {
    const signature = bytesFromBase64Url(signaturePart)
    return verifyHmac(hash, utf8Bytes(secret), utf8Bytes(`${headerPart}.${payloadPart}`), signature)
      ? `valid · HMAC-${algorithm}`
      : "invalid · the signature does not match the secret"
  } catch (cause) {
    return `not checked · ${messageOf(cause)}`
  }
}

const decodeToken = (text: string, secret: string, nowSeconds: number) => {
  const raw = text.trim()
  if (raw.length === 0) throw new Error("Paste a JWT first.")
  const token = (raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : raw).replace(
    /\s+/gu,
    "",
  )
  const parts = token.split(".")
  if (parts.length !== 3) {
    throw new Error(`A JWT needs three dot-separated parts; this one has ${parts.length}.`)
  }
  const headerPart = parts[0] ?? ""
  const payloadPart = parts[1] ?? ""
  const header = decoderPart(headerPart, "header")
  const payload = decoderPart(payloadPart, "payload")
  const claims = ["exp", "iat", "nbf"]
    .map((name) => claimLine(name, payload[name], nowSeconds))
    .filter((line): line is string => line !== null)
  const signature =
    secret.length > 0
      ? decoderSignature(header, token, secret)
      : "not checked · add an HMAC secret to verify"
  const output = [
    `JWT · ${typeof header["alg"] === "string" ? header["alg"] : "no alg"}`,
    "",
    "Header",
    JSON.stringify(header, null, 2),
    "",
    "Payload",
    JSON.stringify(payload, null, 2),
    ...(claims.length > 0 ? ["", "Claims", ...claims] : []),
    "",
    "Signature",
    `  ${signature}`,
  ].join("\n")

  return {
    primaryText: output,
    blocks: [
      B.code("json", JSON.stringify({ header, payload }, null, 2), { fileName: "jwt.json" }),
      B.stats([
        ["Algorithm", typeof header["alg"] === "string" ? header["alg"] : "none"],
        [
          "Claims",
          claims.length > 0
            ? claims.map((line) => line.trim()).join(" · ")
            : "No exp, iat or nbf claim",
        ],
        ["Signature", signature],
      ]),
      B.notice(
        "info",
        "Decoded locally.",
        "The token and any secret stay in this tab. A signature check is not a trust decision.",
      ),
    ],
  }
}

/* -------------------------------------------------------------------------- */
/* Token Inspect: the old JSON receipt with a structured claim status.        */
/* -------------------------------------------------------------------------- */

const inspectorPart = (part: string, label: string): Record<string, unknown> => {
  let bytes: Uint8Array
  try {
    bytes = bytesFromBase64Url(part)
  } catch {
    throw new Error(`The ${label} is not valid Base64URL.`)
  }
  const decoded = utf8Text(bytes)
  let parsed: unknown
  try {
    parsed = JSON.parse(decoded)
  } catch {
    throw new Error(`The ${label} is not valid JSON.`)
  }
  if (!isRecord(parsed)) throw new Error(`The ${label} is not a JSON object.`)
  return parsed
}

const dateFromSeconds = (seconds: number | undefined): string | undefined => {
  if (seconds === undefined) return undefined
  const milliseconds = seconds * 1000
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > 8.64e15) return undefined
  return new Date(milliseconds).toISOString()
}

const claimNumber = (claims: Record<string, unknown>, key: string): number | undefined => {
  const value = claims[key]
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

const inspectSignature = (
  header: Record<string, unknown>,
  token: string,
  secret: string,
): Record<string, unknown> => {
  const algorithm = algorithmOf(header)
  if (secret.length === 0) {
    return {
      checked: false,
      reason: "Add an HMAC secret to check an HS256, HS384, or HS512 signature.",
    }
  }
  const hash = HMAC_ALGORITHMS[algorithm]
  if (hash === undefined) {
    return {
      checked: false,
      algorithm: algorithm || "missing",
      reason: "This tool verifies HMAC signatures only. The token uses another algorithm.",
    }
  }
  const [headerPart = "", payloadPart = "", signaturePart = ""] = token.split(".")
  try {
    const signature = bytesFromBase64Url(signaturePart)
    const valid = verifyHmac(
      hash,
      utf8Bytes(secret),
      utf8Bytes(`${headerPart}.${payloadPart}`),
      signature,
    )
    return { checked: true, algorithm, valid }
  } catch {
    return {
      checked: true,
      algorithm,
      valid: false,
      reason: "The signature is not valid Base64URL.",
    }
  }
}

const inspectToken = (text: string, secret: string, now: Date) => {
  const token = text.trim()
  if (token.length === 0) throw new Error("Paste a JWT first.")
  const parts = token.split(".")
  if (parts.length !== 3) {
    throw new Error("A signed JWT has three parts separated by dots. This one does not.")
  }
  const [headerPart = "", payloadPart = "", signaturePart = ""] = parts
  if (headerPart.length === 0 || payloadPart.length === 0) {
    throw new Error("The JWT is missing its header, payload, or signature.")
  }

  const header = inspectorPart(headerPart, "JWT header")
  const payload = inspectorPart(payloadPart, "JWT payload")
  const nowSeconds = Math.floor(now.getTime() / 1000)
  const exp = claimNumber(payload, "exp")
  const iat = claimNumber(payload, "iat")
  const nbf = claimNumber(payload, "nbf")
  const expired = exp !== undefined && nowSeconds >= exp
  const notYetValid = nbf !== undefined && nowSeconds < nbf
  const status = expired
    ? "expired"
    : notYetValid
      ? "not yet valid"
      : exp === undefined
        ? "no expiry"
        : "valid"
  const issuedAt = dateFromSeconds(iat)
  const notBefore = dateFromSeconds(nbf)
  const expiresAt = dateFromSeconds(exp)
  const signature = inspectSignature(
    header,
    `${headerPart}.${payloadPart}.${signaturePart}`,
    secret,
  )

  const receipt = {
    header,
    payload,
    claims: {
      status,
      validNow: !expired && !notYetValid,
      expired,
      notYetValid,
      ...(issuedAt === undefined ? {} : { issuedAt }),
      ...(notBefore === undefined ? {} : { notBefore }),
      ...(expiresAt === undefined ? {} : { expiresAt }),
      ...(exp === undefined ? {} : { secondsRemaining: exp - nowSeconds }),
      checkedAt: new Date(nowSeconds * 1000).toISOString(),
    },
    signature,
  }
  const output = JSON.stringify(receipt, null, 2)
  const checked = signature["checked"] === true
  const valid = signature["valid"] === true

  return {
    primaryText: output,
    blocks: [
      B.json(receipt),
      B.stats([
        ["Status", status],
        ["Signature", checked ? (valid ? "valid HMAC" : "invalid HMAC") : "not checked"],
        ["Checked at", new Date(nowSeconds * 1000).toISOString()],
      ]),
      B.notice(
        "info",
        "Inspected locally.",
        "Expiry uses your device clock. The token and secret never enter the URL or leave this tab.",
      ),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    try {
      if (ctx.presetSlug === "jwt-inspect") {
        return inspectToken(values.text, values.secret, ctx.now)
      }
      return decodeToken(values.text, values.secret, Math.floor(ctx.now.getTime() / 1000))
    } catch (cause) {
      return errorNotice(cause)
    }
  },
})
