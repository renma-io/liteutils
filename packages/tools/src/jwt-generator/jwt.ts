import { hmac } from "@noble/hashes/hmac.js"
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js"
import { base64UrlFromBytes, utf8Bytes } from "../_shared/bytes.ts"

export type JwtAlgorithm = "HS256" | "HS384" | "HS512"

export interface JwtSigned {
  readonly token: string
  readonly header: string
  readonly payload: string
  readonly signature: string
  readonly algorithm: JwtAlgorithm
}

export type JwtResult =
  | { readonly ok: true; readonly value: JwtSigned }
  | { readonly ok: false; readonly message: string }

const HASHES = {
  HS256: sha256,
  HS384: sha384,
  HS512: sha512,
} as const

const segment = (value: string): string => base64UrlFromBytes(utf8Bytes(value))

/**
 * Sign a compact JWT with an HMAC key. The key and the token stay in local
 * variables; callers decide whether to display the token, and there is no
 * logging here.
 */
export const signJwt = (
  algorithm: JwtAlgorithm,
  payloadText: string,
  secret: string,
): JwtResult => {
  if (secret.trim().length === 0) {
    return { ok: false, message: "Enter a signing secret. An HMAC JWT needs a key." }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(payloadText)
  } catch (cause) {
    return {
      ok: false,
      message:
        `The payload is not valid JSON. ${cause instanceof Error ? cause.message : ""}`.trim(),
    }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, message: 'The payload must be a JSON object, such as {"sub":"123"}.' }
  }
  const header = JSON.stringify({ alg: algorithm, typ: "JWT" })
  const payload = JSON.stringify(parsed)
  const signingInput = `${segment(header)}.${segment(payload)}`
  const signature = base64UrlFromBytes(
    hmac(HASHES[algorithm], utf8Bytes(secret), utf8Bytes(signingInput)),
  )
  return {
    ok: true,
    value: {
      token: `${signingInput}.${signature}`,
      header,
      payload,
      signature,
      algorithm,
    },
  }
}
