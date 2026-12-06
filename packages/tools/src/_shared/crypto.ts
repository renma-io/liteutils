/**
 * Synchronous cryptography for the local-only tools.
 *
 * AES-256-GCM and PBKDF2-SHA-256 come from @noble/ciphers and @noble/hashes,
 * so encryption runs anywhere the tools render (browser, worker, prerender)
 * without waiting for WebCrypto. The byte layout and error copy are the frozen
 * legacy format:
 *
 *   text:  `enc1:` + Base64(salt[16] || iv[12] || AES-GCM(plaintext || tag[16]))
 *   file:  `LUTSIG1` + salt[16] || iv[12] || AES-GCM(plaintext || tag[16])
 *
 * PBKDF2-HMAC-SHA-256 uses 100,000 iterations and a 256-bit key. The output is
 * byte-for-byte compatible with `crypto.subtle` and with messages and `.enc`
 * files produced by the legacy pages.
 */

import { gcm } from "@noble/ciphers/aes.js"
import { equalBytes, randomBytes } from "@noble/ciphers/utils.js"
import { hmac } from "@noble/hashes/hmac.js"
import { sha1 } from "@noble/hashes/legacy.js"
import { pbkdf2 } from "@noble/hashes/pbkdf2.js"
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js"
import { base64FromBytes, bytesFromBase64, concatBytes, utf8Bytes, utf8Text } from "./bytes.ts"

export const TEXT_PREFIX = "enc1:"
export const SALT_LENGTH = 16
export const IV_LENGTH = 12
export const TAG_LENGTH = 16
export const AES_KEY_LENGTH = 32
export const PBKDF2_ITERATIONS = 100_000
export const FILE_MAGIC: readonly number[] = Object.freeze([
  0x4c, 0x55, 0x54, 0x53, 0x49, 0x47, 0x31,
]) // LUTSIG1

export type HashAlgorithm = "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512"

export interface PayloadOptions {
  /** Fixed salt, for tests and fixtures. Defaults to 16 CSPRNG bytes. */
  readonly salt?: Uint8Array
  /** Fixed nonce, for tests and fixtures. Defaults to 12 CSPRNG bytes. */
  readonly iv?: Uint8Array
  /** PBKDF2 work factor. Defaults to the frozen 100,000 iterations. */
  readonly iterations?: number
}

const deriveKey = (passphrase: string, salt: Uint8Array, iterations: number): Uint8Array => {
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new Error("PBKDF2 iterations must be a positive whole number.")
  }
  return pbkdf2(sha256, utf8Bytes(passphrase), salt, {
    c: iterations,
    dkLen: AES_KEY_LENGTH,
  })
}

/** Derive the legacy 256-bit AES key with PBKDF2-HMAC-SHA-256. */
export const deriveAesKey = (
  passphrase: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
): Uint8Array => deriveKey(passphrase, salt, iterations)

const requireIv = (iv: Uint8Array): Uint8Array => {
  if (iv.length !== IV_LENGTH) {
    throw new Error(`AES-GCM needs a ${IV_LENGTH}-byte nonce.`)
  }
  return iv
}

const requireKey = (key: Uint8Array): Uint8Array => {
  if (key.length !== AES_KEY_LENGTH) {
    throw new Error(`AES-256 needs a ${AES_KEY_LENGTH}-byte key.`)
  }
  return key
}

/** Encrypt plaintext with AES-256-GCM. The returned bytes end with the 16-byte tag. */
export const aesGcmEncrypt = (key: Uint8Array, iv: Uint8Array, plain: Uint8Array): Uint8Array =>
  gcm(requireKey(key), requireIv(iv)).encrypt(plain)

/** Decrypt AES-256-GCM ciphertext (including its tag). Throws on a bad tag. */
export const aesGcmDecrypt = (key: Uint8Array, iv: Uint8Array, sealed: Uint8Array): Uint8Array =>
  gcm(requireKey(key), requireIv(iv)).decrypt(sealed)

/** Build one legacy salt || iv || ciphertext payload. */
export const encryptPayload = (
  plain: Uint8Array,
  passphrase: string,
  options: PayloadOptions = {},
): Uint8Array => {
  const salt = options.salt ?? randomBytes(SALT_LENGTH)
  const iv = options.iv ?? randomBytes(IV_LENGTH)
  if (salt.length !== SALT_LENGTH) {
    throw new Error(`The encryption salt must be ${SALT_LENGTH} bytes.`)
  }
  requireIv(iv)
  const key = deriveAesKey(passphrase, salt, options.iterations)
  return concatBytes(salt, iv, aesGcmEncrypt(key, iv, plain))
}

/** Open one legacy salt || iv || ciphertext payload. */
export const decryptPayload = (
  payload: Uint8Array,
  passphrase: string,
  target: "message" | "file" = "message",
  iterations = PBKDF2_ITERATIONS,
): Uint8Array => {
  if (payload.length < SALT_LENGTH + IV_LENGTH + TAG_LENGTH) {
    throw new Error(`The encrypted ${target} is incomplete or damaged.`)
  }
  const salt = payload.slice(0, SALT_LENGTH)
  const iv = payload.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
  const sealed = payload.slice(SALT_LENGTH + IV_LENGTH)
  const key = deriveAesKey(passphrase, salt, iterations)
  try {
    return aesGcmDecrypt(key, iv, sealed)
  } catch {
    throw new Error(
      `Wrong passphrase or the encrypted ${target} is damaged. Check the passphrase and try again.`,
    )
  }
}

/** Lock text into the legacy `enc1:` message format. */
export const encryptText = (
  plain: string,
  passphrase: string,
  options: PayloadOptions = {},
): string =>
  `${TEXT_PREFIX}${base64FromBytes(encryptPayload(utf8Bytes(plain), passphrase, options))}`

/** Unlock one legacy `enc1:` message. */
export const decryptText = (value: string, passphrase: string): string => {
  const trimmed = value.trim()
  if (!trimmed.startsWith(TEXT_PREFIX)) {
    throw new Error("This is not a Text Lock message. It should start with enc1:.")
  }
  const encoded = trimmed.slice(TEXT_PREFIX.length).replace(/\s+/gu, "")
  let payload: Uint8Array
  try {
    payload = bytesFromBase64(encoded)
  } catch {
    throw new Error("The Text Lock payload is not valid Base64. Check for a missing character.")
  }
  return utf8Text(decryptPayload(payload, passphrase, "message"))
}

export const hasFileMagic = (bytes: Uint8Array): boolean =>
  FILE_MAGIC.every((byte, index) => bytes[index] === byte)

/** Lock file bytes into the legacy `LUTSIG1` container. */
export const sealFile = (
  plain: Uint8Array,
  passphrase: string,
  options: PayloadOptions = {},
): Uint8Array =>
  concatBytes(Uint8Array.from(FILE_MAGIC), encryptPayload(plain, passphrase, options))

/** Open one legacy `LUTSIG1` container. */
export const openFile = (sealed: Uint8Array, passphrase: string): Uint8Array => {
  if (!hasFileMagic(sealed)) {
    throw new Error(
      "This is not a File Lock .enc file. Choose a file made by File Lock, or use Text Unlock for enc1: text.",
    )
  }
  return decryptPayload(sealed.slice(FILE_MAGIC.length), passphrase, "file")
}

export const digestBytes = (algorithm: HashAlgorithm, data: Uint8Array): Uint8Array => {
  switch (algorithm) {
    case "SHA-1":
      return sha1(data)
    case "SHA-256":
      return sha256(data)
    case "SHA-384":
      return sha384(data)
    case "SHA-512":
      return sha512(data)
    default:
      throw new Error(`Unsupported digest algorithm: ${String(algorithm)}.`)
  }
}

export const digestHex = (algorithm: HashAlgorithm, data: Uint8Array): string =>
  [...digestBytes(algorithm, data)].map((byte) => byte.toString(16).padStart(2, "0")).join("")

export const hmacBytes = (
  algorithm: HashAlgorithm,
  key: Uint8Array,
  message: Uint8Array,
): Uint8Array => {
  switch (algorithm) {
    case "SHA-1":
      return hmac(sha1, key, message)
    case "SHA-256":
      return hmac(sha256, key, message)
    case "SHA-384":
      return hmac(sha384, key, message)
    case "SHA-512":
      return hmac(sha512, key, message)
    default:
      throw new Error(`Unsupported HMAC algorithm: ${String(algorithm)}.`)
  }
}

export const hmacHex = (algorithm: HashAlgorithm, key: Uint8Array, message: Uint8Array): string =>
  [...hmacBytes(algorithm, key, message)].map((byte) => byte.toString(16).padStart(2, "0")).join("")

/** Compare a supplied MAC with a freshly computed one in constant time. */
export const verifyHmac = (
  algorithm: HashAlgorithm,
  key: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
): boolean => equalBytes(hmacBytes(algorithm, key, message), signature)
