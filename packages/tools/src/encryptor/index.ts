import { B, defineCompute } from "@liteutils/toolkit"
import {
  IV_LENGTH,
  PBKDF2_ITERATIONS,
  SALT_LENGTH,
  decryptText,
  encryptText,
} from "../_shared/crypto.ts"
import { meta } from "./meta.ts"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The message could not be read."

const errorNotice = (cause: unknown) => ({
  blocks: [B.notice("error", messageOf(cause))],
})

/** One uniform byte from the host's cryptographic random source. */
const randomByte = (random: () => number): number =>
  Math.min(255, Math.max(0, Math.floor(random() * 256)))

const randomBytes = (length: number, random: () => number): Uint8Array =>
  Uint8Array.from({ length }, () => randomByte(random))

const formatStats = (encrypted: boolean) =>
  [
    ["Cipher", "AES-256-GCM"],
    ["Key derivation", `PBKDF2-SHA-256 · ${PBKDF2_ITERATIONS.toLocaleString("en-US")} rounds`],
    [
      encrypted ? "Salt and nonce" : "Wire format",
      encrypted
        ? `${SALT_LENGTH} + ${IV_LENGTH} bytes · fresh every run`
        : `enc1: · Base64(salt ${SALT_LENGTH} + nonce ${IV_LENGTH} + ciphertext)`,
    ],
  ] as const

export default defineCompute(meta, {
  compute: (values, ctx) => {
    if (ctx.presetSlug === "decrypt-text") {
      if (values.passphrase.length === 0) {
        return errorNotice(
          new Error("Add a passphrase first. It is the only key to this file or message."),
        )
      }
      try {
        const plain = decryptText(values.text, values.passphrase)
        return {
          primaryText: plain,
          blocks: [
            B.code("text", plain, { fileName: "unlocked.txt" }),
            B.stats(formatStats(false)),
            B.notice(
              "info",
              "Unlocked locally.",
              "The message was authenticated before the text was returned. Nothing was uploaded or stored.",
            ),
          ],
        }
      } catch (cause) {
        return errorNotice(cause)
      }
    }

    if (values.text.length === 0) {
      return errorNotice(new Error("Add the text you want to lock first."))
    }
    if (values.passphrase.length === 0) {
      return errorNotice(
        new Error("Add a passphrase first. It is the only key to this file or message."),
      )
    }

    try {
      const locked = encryptText(values.text, values.passphrase, {
        salt: randomBytes(SALT_LENGTH, ctx.random),
        iv: randomBytes(IV_LENGTH, ctx.random),
      })
      return {
        primaryText: locked,
        blocks: [
          B.code("text", locked, { fileName: "locked.txt" }),
          B.stats(formatStats(true)),
          B.notice(
            "warn",
            "The passphrase is the only key.",
            "There is no recovery key. Send the passphrase through a different channel from the message.",
          ),
        ],
      }
    } catch (cause) {
      return errorNotice(cause)
    }
  },
})
