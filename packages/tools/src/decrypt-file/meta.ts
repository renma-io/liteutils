import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen File Unlock page. It reads the same `LUTSIG1`
 * container and keeps the passphrase-only field model; a damaged or foreign
 * file gets the original guidance instead of a generic decryption failure.
 */
export const meta = defineMeta({
  id: "decrypt-file",
  kind: "job",
  icon: "key",
  fields: {
    passphrase: F.text("Passphrase", "", {
      hint: "The passphrase used when the file was locked.",
    }),
  },
  accepts: {
    tokens: ["any"],
    mimes: [],
    extensions: [".enc"],
    multiple: false,
    min: 1,
    max: 1,
  },
  primaryAction: "Unlock",
  produces: { type: "files", tokens: ["any"], arity: "one" },
  presets: [
    {
      slug: "decrypt-file",
      name: "Decrypt File",
      description: "Unlock a File Lock .enc container with its passphrase and restore the original file.",
      category: "security",
      alsoIn: ["files"],
      keywords: [
        "decrypt file",
        "unlock file",
        "open enc file",
        "remove password from file",
        "file lock",
      ],
      featured: true,
      copy: {
        example: "budget.xlsx.enc + passphrase → budget.xlsx",
        howTo: [
          "Drop the .enc file made by File Lock",
          "Enter the same passphrase that locked it",
          "Unlock and download the restored file",
        ],
        faq: [
          {
            q: "The passphrase is right but the file will not open.",
            a: "A truncated download or an edited file will fail the authentication check. Try a fresh copy of the .enc file before assuming the passphrase is wrong.",
          },
          {
            q: "Can this open the old enc1: text format?",
            a: "No. Use Text Unlock for enc1: messages; this page expects the LUTSIG1 file container.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    passphrase: options["passphrase"] ?? "",
  }),
})
