import { B, defineJob, fmt } from "@liteutils/toolkit"
import { openFile } from "../_shared/crypto.ts"
import { decryptedName, mimeForName } from "../_shared/encryptedFiles.ts"
import { readWholeFile } from "../_shared/files.ts"
import { meta } from "./meta.ts"

/** Opens the frozen `LUTSIG1` container and restores the original MIME type. */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => [{ label: "Input", value: fmt.bytes(file.size) }],
  run: async (input, ctx) => {
    const file = input.files[0]
    if (file === undefined) throw new Error("Stage a File Lock .enc file to unlock.")
    const passphrase = input.values.passphrase
    if (passphrase.length === 0) {
      throw new Error("Add a passphrase first. It is the only key to this file or message.")
    }
    ctx.progress(15, `Reading ${file.name}`)
    const sealed = await readWholeFile(file)
    ctx.progress(45, "Deriving key")
    const plain = openFile(sealed, passphrase)
    const name = decryptedName(file.name)
    const mime = mimeForName(name)
    const bytes = Uint8Array.from(plain)
    ctx.progress(100, "Done")
    return {
      primaryText: [
        `Unlocked ${file.name} → ${name}`,
        `${fmt.bytes(file.size)} → ${fmt.bytes(bytes.byteLength)}`,
        "AES-256-GCM · PBKDF2-SHA-256 · 100,000 rounds",
      ].join("\n"),
      blocks: [
        B.file(name, mime, new File([bytes], name, { type: mime })),
        B.stats([
          ["Algorithm", "AES-256-GCM"],
          ["Key derivation", "PBKDF2-SHA-256"],
          ["Rounds", "100,000"],
          ["Size", `${fmt.bytes(file.size)} → ${fmt.bytes(bytes.byteLength)}`],
        ]),
      ],
    }
  },
})
