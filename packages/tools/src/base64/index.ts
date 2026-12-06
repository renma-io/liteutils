import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { base64FromBytes, bytesFromBase64, utf8Bytes } from "../_shared/bytes.ts"
import { meta } from "./meta.ts"

const BASE64_URL = /^[A-Za-z0-9+/_-]*={0,2}$/u

const normalizeBase64 = (value: string): string => {
  const compact = value.replace(/\s+/gu, "")
  if (!BASE64_URL.test(compact)) {
    throw new Error(
      "This is not valid Base64. Check for characters outside A–Z, a–z, 0–9, +, /, -, _ and =.",
    )
  }
  const standard = compact.replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/u, "")
  if (standard.length % 4 === 1) throw new Error("This Base64 string has an impossible length.")
  return standard.padEnd(standard.length + ((4 - (standard.length % 4)) % 4), "=")
}

const decodeBase64Text = (value: string): string => {
  let payload = value.trim()
  if (payload.toLowerCase().startsWith("data:")) {
    const comma = payload.indexOf(",")
    if (comma === -1) throw new Error("This data URL has no comma before its payload.")
    const metadata = payload.slice(5, comma)
    payload = payload.slice(comma + 1)
    if (!metadata.toLowerCase().includes(";base64")) {
      try {
        return decodeURIComponent(payload)
      } catch {
        return payload
      }
    }
  }
  let bytes: Uint8Array
  try {
    bytes = bytesFromBase64(normalizeBase64(payload))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    throw new Error(`This is not valid Base64. ${message}`.trim())
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    throw new Error(
      `The Base64 decoded to ${bytes.byteLength} bytes, but those bytes are not valid UTF-8 text.`,
    )
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (values.text.trim().length === 0) {
        throw new Error("Paste text to encode or decode.")
      }
      if (values.mode === "decode") {
        const decoded = decodeBase64Text(values.text)
        return {
          primaryText: decoded,
          blocks: [
            B.code("text", decoded, { fileName: "decoded.txt" }),
            B.stats([
              ["Mode", "Decode"],
              ["Input", `${values.text.length.toLocaleString("en-US")} characters`],
              ["Output", `${decoded.length.toLocaleString("en-US")} characters`],
            ]),
            B.notice(
              "info",
              "Decoded locally.",
              "Base64 is an encoding, not encryption; the text never leaves this tab.",
            ),
          ],
        }
      }

      const encoded = base64FromBytes(utf8Bytes(values.text))
      const output = values.dataUrl
        ? `data:text/plain;charset=utf-8;base64,${encoded}`
        : values.urlSafe
          ? encoded.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")
          : encoded
      return {
        primaryText: output,
        blocks: [
          B.code("text", output, { fileName: "base64.txt" }),
          B.stats([
            ["Mode", "Encode"],
            ["Input", `${values.text.length.toLocaleString("en-US")} characters`],
            ["Output", `${fmt.bytes(utf8Bytes(output).byteLength)} Base64`],
            [
              "Alphabet",
              values.dataUrl ? "Data URL" : values.urlSafe ? "URL-safe" : "Standard",
            ],
          ]),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Could not convert this value",
            cause instanceof Error && cause.message.length > 0
              ? cause.message
              : "The Base64 conversion failed.",
          ),
        ],
      }
    }
  },
})
