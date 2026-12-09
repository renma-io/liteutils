import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { signJwt } from "./jwt.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const signed = signJwt(values.algorithm, values.payload, values.secret)
    if (!signed.ok) {
      return {
        blocks: [B.notice("error", "That token could not be signed.", signed.message)],
      }
    }
    const result = signed.value
    let expires = "Not set"
    try {
      const payload: unknown = JSON.parse(result.payload)
      if (typeof payload === "object" && payload !== null && !Array.isArray(payload)) {
        const exp = (payload as Readonly<Record<string, unknown>>)["exp"]
        if (typeof exp === "number" && Number.isFinite(exp)) {
          expires = new Date(exp * 1000).toISOString()
        }
      }
    } catch {
      // The payload was parsed before signing, so this is only a display guard.
    }
    return {
      primaryText: result.token,
      blocks: [
        B.code("text", result.token, { fileName: "token.jwt" }),
        B.stats([
          ["Algorithm", result.algorithm],
          ["Header", `${result.header.length} characters`],
          ["Payload", `${result.payload.length} characters`],
          ["Signature", `${result.signature.length} characters`],
          ["Expires", expires],
        ]),
        B.notice(
          "warn",
          "Keep the key and the token apart.",
          "This page signs locally and never adds the token or the key to the URL, a recipe, a receipt or the generated catalog. Do not share a real signing secret with the token.",
        ),
      ],
    }
  },
})
