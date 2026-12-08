import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { generateKeyPair } from "./keys.ts"
import { meta } from "./meta.ts"

type KeyValues = ValuesOf<typeof meta.fields>

const sshName = (algorithm: string): string => {
  if (algorithm.startsWith("RSA")) return "id_rsa"
  if (algorithm.startsWith("ECDSA")) return "id_ecdsa"
  return "id_ed25519"
}

const result = async (
  values: KeyValues,
  progress: (pct: number, stage: string) => void,
): Promise<Result> => {
  progress(10, "Generating the key pair")
  const pair = await generateKeyPair({ algorithm: values.algorithm, comment: values.comment })
  progress(70, "Writing the key text")
  const view = values.view === "ssh" ? "ssh" : "pem"
  const stats = B.stats([
    ["Algorithm", pair.algorithm],
    ["Key size", pair.keySize],
    ["Fingerprint", pair.fingerprint],
    ["Output", view === "ssh" ? "OpenSSH" : "PEM"],
  ])
  if (view === "ssh") {
    const name = sshName(pair.algorithm)
    const text = `${pair.sshPrivate}\n\n${pair.sshPublic}`
    progress(100, "Done")
    return {
      blocks: [
        B.code("text", pair.sshPrivate, { fileName: name }),
        B.code("text", pair.sshPublic, { fileName: `${name}.pub` }),
        stats,
        B.notice(
          "warn",
          "The private key is not encrypted.",
          "Store it with chmod 600, or add a passphrase with ssh-keygen -p before using it anywhere shared.",
        ),
      ],
      primaryText: text,
    }
  }
  const text = `${pair.pemPrivate}\n\n${pair.pemPublic}`
  progress(100, "Done")
  return {
    blocks: [
      B.code("text", pair.pemPrivate, { fileName: "private-key.pem" }),
      B.code("text", pair.pemPublic, { fileName: "public-key.pem" }),
      stats,
      B.notice(
        "warn",
        "The private key is not encrypted.",
        "Keep it secret and add a passphrase with your own tooling before storing it in production.",
      ),
    ],
    primaryText: text,
  }
}

/**
 * WebCrypto generation is asynchronous, so this is a zero-file job. It runs in
 * the pooled worker; `chain: false` keeps private key material out of recipes
 * and stacks even though the result is text.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: async (input, ctx) => {
    try {
      return await result(input.values, ctx.progress)
    } catch (cause) {
      const message =
        cause instanceof Error && cause.message.trim().length > 0
          ? cause.message
          : "The browser could not generate this key."
      return { blocks: [B.notice("error", "Could not generate this key", message)] }
    }
  },
})
