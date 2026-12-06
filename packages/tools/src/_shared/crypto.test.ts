import { describe, expect, it } from "vitest"
import {
  arrayBufferOf,
  base64FromBytes,
  bytesFromBase64,
  concatBytes,
  hexFromBytes,
  utf8Bytes,
  utf8Text,
} from "./bytes.ts"
import {
  FILE_MAGIC,
  IV_LENGTH,
  PBKDF2_ITERATIONS,
  SALT_LENGTH,
  TAG_LENGTH,
  TEXT_PREFIX,
  aesGcmDecrypt,
  aesGcmEncrypt,
  decryptPayload,
  decryptText,
  deriveAesKey,
  digestBytes,
  encryptPayload,
  encryptText,
  hasFileMagic,
  hmacBytes,
  openFile,
  sealFile,
  verifyHmac,
  type HashAlgorithm,
} from "./crypto.ts"

const subtle = globalThis.crypto.subtle

const LEGACY_MESSAGE =
  "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A=="
const LEGACY_PASSPHRASE = "paper lantern"
const LEGACY_PLAINTEXT = "The launch code is 0421. Share it only with the desk."
const LEGACY_SALT = Uint8Array.from({ length: 16 }, (_value, index) => index)
const LEGACY_IV = Uint8Array.from({ length: 12 }, (_value, index) => 16 + index)

const webAesKey = async (passphrase: string, salt: Uint8Array): Promise<Uint8Array> => {
  const material = await subtle.importKey(
    "raw",
    arrayBufferOf(utf8Bytes(passphrase)),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  return new Uint8Array(
    await subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: arrayBufferOf(salt),
        iterations: 100_000,
      },
      material,
      256,
    ),
  )
}

const webSeal = async (key: Uint8Array, iv: Uint8Array, plain: Uint8Array): Promise<Uint8Array> => {
  const imported = await subtle.importKey("raw", arrayBufferOf(key), "AES-GCM", false, ["encrypt"])
  return new Uint8Array(
    await subtle.encrypt(
      { name: "AES-GCM", iv: arrayBufferOf(iv) },
      imported,
      arrayBufferOf(plain),
    ),
  )
}

describe("shared crypto", () => {
  it("pins the legacy format constants", () => {
    expect(TEXT_PREFIX).toBe("enc1:")
    expect(SALT_LENGTH).toBe(16)
    expect(IV_LENGTH).toBe(12)
    expect(TAG_LENGTH).toBe(16)
    expect(PBKDF2_ITERATIONS).toBe(100_000)
    expect([...FILE_MAGIC]).toEqual([0x4c, 0x55, 0x54, 0x53, 0x49, 0x47, 0x31])
  })

  it("decrypts the frozen legacy enc1 fixture", async () => {
    expect(decryptText(LEGACY_MESSAGE, LEGACY_PASSPHRASE)).toBe(LEGACY_PLAINTEXT)
    expect(decryptText(`  ${LEGACY_MESSAGE}\n`, LEGACY_PASSPHRASE)).toBe(LEGACY_PLAINTEXT)

    const payload = bytesFromBase64(LEGACY_MESSAGE.slice(TEXT_PREFIX.length))
    const salt = payload.slice(0, 16)
    const iv = payload.slice(16, 28)
    const sealed = payload.slice(28)
    const key = await webAesKey(LEGACY_PASSPHRASE, salt)
    const imported = await subtle.importKey("raw", arrayBufferOf(key), "AES-GCM", false, [
      "decrypt",
    ])
    const plain = await subtle.decrypt(
      { name: "AES-GCM", iv: arrayBufferOf(iv) },
      imported,
      arrayBufferOf(sealed),
    )
    expect(utf8Text(new Uint8Array(plain))).toBe(LEGACY_PLAINTEXT)
  })

  it("derives keys and encrypts exactly like WebCrypto", async () => {
    const plain = utf8Bytes("The launch code is 0421.")
    const key = deriveAesKey(LEGACY_PASSPHRASE, LEGACY_SALT)
    const webKey = await webAesKey(LEGACY_PASSPHRASE, LEGACY_SALT)
    expect(hexFromBytes(key)).toBe(hexFromBytes(webKey))

    const sealed = aesGcmEncrypt(key, LEGACY_IV, plain)
    const webSealed = await webSeal(webKey, LEGACY_IV, plain)
    expect(hexFromBytes(sealed)).toBe(hexFromBytes(webSealed))
    expect(aesGcmDecrypt(webKey, LEGACY_IV, webSealed)).toEqual(plain)

    const payload = encryptPayload(plain, LEGACY_PASSPHRASE, {
      salt: LEGACY_SALT,
      iv: LEGACY_IV,
    })
    expect(payload).toEqual(concatBytes(LEGACY_SALT, LEGACY_IV, webSealed))
    expect(decryptPayload(payload, LEGACY_PASSPHRASE)).toEqual(plain)
    expect(
      decryptPayload(concatBytes(LEGACY_SALT, LEGACY_IV, webSealed), LEGACY_PASSPHRASE),
    ).toEqual(plain)
  })

  it("round-trips the legacy text and file containers", () => {
    const textPayload = encryptText(LEGACY_PLAINTEXT, LEGACY_PASSPHRASE, {
      salt: LEGACY_SALT,
      iv: LEGACY_IV,
    })
    expect(textPayload.startsWith("enc1:")).toBe(true)
    expect(textPayload).toBe(
      `enc1:${base64FromBytes(
        encryptPayload(utf8Bytes(LEGACY_PLAINTEXT), LEGACY_PASSPHRASE, {
          salt: LEGACY_SALT,
          iv: LEGACY_IV,
        }),
      )}`,
    )
    expect(decryptText(textPayload, LEGACY_PASSPHRASE)).toBe(LEGACY_PLAINTEXT)

    const sealed = sealFile(utf8Bytes(LEGACY_PLAINTEXT), LEGACY_PASSPHRASE, {
      salt: LEGACY_SALT,
      iv: LEGACY_IV,
    })
    expect(sealed.slice(0, FILE_MAGIC.length)).toEqual(Uint8Array.from(FILE_MAGIC))
    expect(hasFileMagic(sealed)).toBe(true)
    expect(openFile(sealed, LEGACY_PASSPHRASE)).toEqual(utf8Bytes(LEGACY_PLAINTEXT))

    const tampered = Uint8Array.from(sealed)
    const last = tampered.length - 1
    tampered[last] = (tampered[last] ?? 0) ^ 1
    expect(() => openFile(tampered, LEGACY_PASSPHRASE)).toThrow(
      /Wrong passphrase or the encrypted file is damaged/,
    )
  })

  it("keeps the legacy errors for bad prefixes, payloads and names", () => {
    expect(() => decryptText("not locked", "x")).toThrow(/should start with enc1:/)
    expect(() => decryptText("enc1:!!!!", "x")).toThrow(/not valid Base64/)
    expect(() => decryptPayload(new Uint8Array(27), "x")).toThrow(
      /encrypted message is incomplete or damaged/,
    )
    expect(() => openFile(utf8Bytes("LUTSIG2 rest"), "x")).toThrow(/not a File Lock \.enc file/)
  })

  it("matches WebCrypto digests and HMACs for every algorithm", async () => {
    const algorithms: ReadonlyArray<HashAlgorithm> = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"]
    const key = utf8Bytes("liteutils-demo")
    const message = utf8Bytes("header.payload")
    for (const algorithm of algorithms) {
      const digest = new Uint8Array(await subtle.digest(algorithm, arrayBufferOf(message)))
      expect(digestBytes(algorithm, message)).toEqual(digest)

      const imported = await subtle.importKey(
        "raw",
        arrayBufferOf(key),
        { name: "HMAC", hash: algorithm },
        false,
        ["sign"],
      )
      const signature = new Uint8Array(await subtle.sign("HMAC", imported, arrayBufferOf(message)))
      expect(hmacBytes(algorithm, key, message)).toEqual(signature)
      expect(verifyHmac(algorithm, key, message, signature)).toBe(true)
      expect(verifyHmac(algorithm, key, utf8Bytes("header.payload!"), signature)).toBe(false)
    }
  })
})
