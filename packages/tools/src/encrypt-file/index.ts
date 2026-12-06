import { B, defineJob, fmt } from "@liteutils/toolkit"
import { sealFile } from "../_shared/crypto.ts"
import { encryptedName } from "../_shared/encryptedFiles.ts"
import { readWholeFile } from "../_shared/files.ts"
import { meta } from "./meta.ts"

/**
 * Encrypts the staged bytes with the frozen `LUTSIG1` container. The worker
 * never needs the DOM: @noble/ciphers supplies AES-GCM synchronously.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => [{ label: "Input", value: fmt.bytes(file.size) }],
  run: async (input, ctx) => {
    const file = input.files[0]
    if (file === undefined) throw new Error("Stage a file to lock.")
    const passphrase = input.values.passphrase
    if (passphrase.length === 0) {
      throw new Error("Add a passphrase first. It is the only key to this file or message.")
    }
    ctx.progress(15, `Reading ${file.name}`)
    const plain = await readWholeFile(file)
    ctx.progress(45, "Deriving key")
    const sealed = sealFile(plain, passphrase)
    const name = encryptedName(file.name)
    const bytes = Uint8Array.from(sealed)
    ctx.progress(100, "Done")
    return {
      primaryText: [
        `Locked ${file.name} → ${name}`,
        `${fmt.bytes(file.size)} → ${fmt.bytes(bytes.byteLength)}`,
        "AES-256-GCM · PBKDF2-SHA-256 · 100,000 rounds",
        "",
        "Keep the passphrase somewhere safe. There is no recovery key.",
      ].join("\n"),
      blocks: [
        B.file(name, "application/octet-stream", new File([bytes], name)),
        B.stats([
          ["Algorithm", "AES-256-GCM"],
          ["Key derivation", "PBKDF2-SHA-256"],
          ["Rounds", "100,000"],
          ["Size", `${fmt.bytes(file.size)} → ${fmt.bytes(bytes.byteLength)}`],
        ]),
        B.notice(
          "warn",
          "There is no recovery key.",
          "Store the passphrase somewhere separate from the .enc file. Losing it means the file cannot be opened.",
        ),
      ],
    }
  },
})
