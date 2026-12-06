import { B, defineJob } from "@liteutils/toolkit"
import { digestHex, hmacHex } from "../_shared/crypto.ts"
import { utf8Bytes } from "../_shared/bytes.ts"
import { meta } from "./meta.ts"

/**
 * The digest is computed over the staged file when there is one and the input
 * mode allows it, otherwise over the text field. The header keeps the frozen
 * `ALGORITHM · label` line so copied output still reads the same.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: async (input, ctx) => {
    ctx.progress(10, "Reading input")
    const file = input.files[0]
    const useFile =
      file !== undefined &&
      (input.values.source === "file" || input.values.source === "auto")
    if (input.values.source === "file" && file === undefined) {
      throw new Error("Stage a file to hash, or switch the input to Text.")
    }
    let data: Uint8Array
    let label: string
    if (useFile && file !== undefined) {
      data = new Uint8Array(await file.arrayBuffer())
      label = `${file.name} · ${file.size.toLocaleString("en-US")} bytes`
    } else {
      const text = input.values.text
      if (text.length === 0) {
        throw new Error("Paste text to hash, or switch the input to File.")
      }
      data = utf8Bytes(text)
      label = `text · ${data.byteLength.toLocaleString("en-US")} bytes`
    }

    ctx.progress(55, input.values.secret.length > 0 ? "Signing HMAC" : "Computing digest")
    const algorithm = input.values.algorithm
    const digest =
      input.values.secret.length > 0
        ? hmacHex(algorithm, utf8Bytes(input.values.secret), data)
        : digestHex(algorithm, data)
    const prefix = input.values.secret.length > 0 ? "HMAC-" : ""
    const text = [
      `${prefix}${algorithm} · ${label}`,
      digest,
      "",
      input.values.secret.length > 0
        ? "The secret key is required to reproduce this HMAC. Share it out of band."
        : "Anyone can compute the same digest from the same input.",
    ].join("\n")
    ctx.progress(100, "Done")

    return {
      primaryText: text,
      blocks: [
        B.code("text", digest, { fileName: "hash.txt" }),
        B.stats([
          ["Algorithm", `${prefix}${algorithm}`],
          ["Input", label],
          ["Bytes", data.byteLength.toLocaleString("en-US")],
          ["Digest", `${digest.length * 4} bits`],
        ]),
      ],
    }
  },
})
