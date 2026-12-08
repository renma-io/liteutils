/**
 * WebCrypto key generation and the two text formats people expect.
 *
 * The private key never leaves the worker except as the text the visitor
 * explicitly copies or downloads. PEM is PKCS#8/SPKI; the SSH view also writes
 * the unencrypted OpenSSH private-key container and an authorized_keys line.
 */

export type KeyAlgorithm = "ec-p256" | "rsa-2048" | "rsa-3072" | "rsa-4096" | "ed25519"
export type KeyView = "pem" | "ssh"

export interface KeyPairText {
  readonly algorithm: string
  readonly keySize: string
  readonly pemPrivate: string
  readonly pemPublic: string
  readonly sshPrivate: string
  readonly sshPublic: string
  readonly sshComment: string
  readonly fingerprint: string
}

const base64 = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const base64Url = (bytes: Uint8Array): string =>
  base64(bytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")

const fromBase64Url = (value: string): Uint8Array<ArrayBuffer> => {
  const normal = value.replaceAll("-", "+").replaceAll("_", "/")
  const padded =
    normal.length % 4 === 0 ? normal : `${normal}${"=".repeat(4 - (normal.length % 4))}`
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

const pem = (label: string, bytes: Uint8Array): string => {
  const body = base64(bytes)
  const lines = body.match(/.{1,64}/gu) ?? []
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`
}

const u32 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, false)
  return bytes
}

const sshString = (value: Uint8Array | string): Uint8Array => {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value
  const out = new Uint8Array(4 + bytes.length)
  out.set(u32(bytes.length), 0)
  out.set(bytes, 4)
  return out
}

const concat = (parts: ReadonlyArray<Uint8Array>): Uint8Array<ArrayBuffer> => {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** RFC 4251 mpint: big-endian, no redundant leading zero, a leading zero if the high bit is set. */
const mpint = (bytes: Uint8Array): Uint8Array => {
  let start = 0
  while (start + 1 < bytes.length && bytes[start] === 0) start += 1
  const value = bytes.slice(start)
  if ((value[0] ?? 0) < 0x80) return sshString(value)
  const padded = new Uint8Array(value.length + 1)
  padded.set(value, 1)
  return sshString(padded)
}

const algorithmOf = (value: string): KeyAlgorithm =>
  value === "rsa-2048" || value === "rsa-3072" || value === "rsa-4096" || value === "ed25519"
    ? value
    : "ec-p256"

const webCryptoAlgorithm = (
  algorithm: KeyAlgorithm,
): {
  readonly generate: AlgorithmIdentifier | RsaHashedKeyGenParams | EcKeyGenParams
  readonly usages: ReadonlyArray<KeyUsage>
} => {
  switch (algorithm) {
    case "rsa-2048":
    case "rsa-3072":
    case "rsa-4096":
      return {
        generate: {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: Number(algorithm.slice(4)),
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        usages: ["sign", "verify"],
      }
    case "ed25519":
      return { generate: { name: "Ed25519" }, usages: ["sign", "verify"] }
    case "ec-p256":
    default:
      return { generate: { name: "ECDSA", namedCurve: "P-256" }, usages: ["sign", "verify"] }
  }
}

const labelFor = (algorithm: KeyAlgorithm): string => {
  switch (algorithm) {
    case "rsa-2048":
    case "rsa-3072":
    case "rsa-4096":
      return `RSA ${algorithm.slice(4)}`
    case "ed25519":
      return "Ed25519"
    case "ec-p256":
    default:
      return "ECDSA P-256"
  }
}

const sizeFor = (algorithm: KeyAlgorithm): string => {
  if (algorithm.startsWith("rsa-")) return `${algorithm.slice(4)} bits`
  if (algorithm === "ed25519") return "256 bits"
  return "256 bits"
}

const sshType = (algorithm: KeyAlgorithm): string => {
  if (algorithm === "ed25519") return "ssh-ed25519"
  if (algorithm.startsWith("rsa-")) return "ssh-rsa"
  return "ecdsa-sha2-nistp256"
}

const ecPoint = (jwk: JsonWebKey): Uint8Array => {
  const x = fromBase64Url(jwk.x ?? "")
  const y = fromBase64Url(jwk.y ?? "")
  const point = new Uint8Array(1 + x.length + y.length)
  point[0] = 4
  point.set(x, 1)
  point.set(y, 1 + x.length)
  return point
}

const sshPublicBlob = (algorithm: KeyAlgorithm, jwk: JsonWebKey): Uint8Array<ArrayBuffer> => {
  if (algorithm === "ed25519") {
    return concat([sshString("ssh-ed25519"), sshString(fromBase64Url(jwk.x ?? ""))])
  }
  if (algorithm.startsWith("rsa-")) {
    return concat([
      sshString("ssh-rsa"),
      mpint(fromBase64Url(jwk.e ?? "")),
      mpint(fromBase64Url(jwk.n ?? "")),
    ])
  }
  return concat([sshString("ecdsa-sha2-nistp256"), sshString("nistp256"), sshString(ecPoint(jwk))])
}

const opensshPrivate = (
  algorithm: KeyAlgorithm,
  publicBlob: Uint8Array,
  privateJwk: JsonWebKey,
  publicJwk: JsonWebKey,
  comment: string,
): Uint8Array => {
  const check = new Uint8Array(4)
  crypto.getRandomValues(check)
  const keyBody: Array<Uint8Array> = [check, check]
  if (algorithm === "ed25519") {
    const seed = fromBase64Url(privateJwk.d ?? "")
    const publicKey = fromBase64Url(publicJwk.x ?? "")
    keyBody.push(
      sshString("ssh-ed25519"),
      sshString(publicKey),
      sshString(concat([seed, publicKey])),
      sshString(comment),
    )
  } else if (algorithm.startsWith("rsa-")) {
    keyBody.push(
      sshString("ssh-rsa"),
      mpint(fromBase64Url(privateJwk.n ?? "")),
      mpint(fromBase64Url(privateJwk.e ?? "")),
      mpint(fromBase64Url(privateJwk.d ?? "")),
      mpint(fromBase64Url(privateJwk.qi ?? "")),
      mpint(fromBase64Url(privateJwk.p ?? "")),
      mpint(fromBase64Url(privateJwk.q ?? "")),
      sshString(comment),
    )
  } else {
    keyBody.push(
      sshString("ecdsa-sha2-nistp256"),
      sshString("nistp256"),
      sshString(ecPoint(publicJwk)),
      mpint(fromBase64Url(privateJwk.d ?? "")),
      sshString(comment),
    )
  }
  const raw = concat(keyBody)
  const pad = (8 - (raw.length % 8)) % 8
  const padding = new Uint8Array(pad)
  for (let index = 0; index < pad; index += 1) padding[index] = index + 1
  const privateBlob = concat([raw, padding])
  const blob = concat([
    new TextEncoder().encode("openssh-key-v1\u0000"),
    sshString("none"),
    sshString("none"),
    sshString(""),
    u32(1),
    sshString(publicBlob),
    sshString(privateBlob),
  ])
  return new TextEncoder().encode(
    `-----BEGIN OPENSSH PRIVATE KEY-----\n${(base64(blob).match(/.{1,70}/gu) ?? []).join("\n")}\n-----END OPENSSH PRIVATE KEY-----\n`,
  )
}

export const generateKeyPair = async (input: {
  readonly algorithm: string
  readonly comment: string
}): Promise<KeyPairText> => {
  const subtle = globalThis.crypto?.subtle
  if (subtle === undefined) {
    throw new Error(
      "This browser does not expose WebCrypto here. Open the page over HTTPS in a current browser.",
    )
  }
  const algorithm = algorithmOf(input.algorithm)
  const spec = webCryptoAlgorithm(algorithm)
  let pair: CryptoKeyPair
  try {
    pair = (await subtle.generateKey(spec.generate, true, [...spec.usages])) as CryptoKeyPair
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    if (message.toLowerCase().includes("ed25519")) {
      throw new Error(
        "This browser does not support Ed25519 key generation. Choose ECDSA P-256 or RSA instead.",
      )
    }
    throw new Error(`The browser could not generate this key. ${message}`.trim())
  }
  const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey))
  const spki = new Uint8Array(await subtle.exportKey("spki", pair.publicKey))
  const publicJwk = await subtle.exportKey("jwk", pair.publicKey)
  const privateJwk = await subtle.exportKey("jwk", pair.privateKey)
  const publicBlob = sshPublicBlob(algorithm, publicJwk)
  const sshPublic = `${sshType(algorithm)} ${base64(publicBlob)}${input.comment.trim().length > 0 ? ` ${input.comment.trim()}` : ""}`
  const sshPrivate = new TextDecoder().decode(
    opensshPrivate(algorithm, publicBlob, privateJwk, publicJwk, input.comment.trim()),
  )
  const digest = new Uint8Array(await subtle.digest("SHA-256", publicBlob))
  return {
    algorithm: labelFor(algorithm),
    keySize: sizeFor(algorithm),
    pemPrivate: pem("PRIVATE KEY", pkcs8),
    pemPublic: pem("PUBLIC KEY", spki),
    sshPrivate,
    sshPublic,
    sshComment: input.comment.trim(),
    fingerprint: `SHA256:${base64(digest).replaceAll("=", "")}`,
  }
}
