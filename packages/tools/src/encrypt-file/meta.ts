import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen File Lock page. The passphrase is the only key and the
 * output keeps the legacy `LUTSIG1` container, so files made by the old page
 * still unlock here (and the other way round).
 */
export const meta = defineMeta({
  id: "encrypt-file",
  kind: "job",
  icon: "lock",
  fields: {
    passphrase: F.text("Passphrase", "", {
      hint: "The only key to this file. There is no recovery key.",
    }),
  },
  accepts: {
    tokens: ["any"],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 1,
    max: 1,
  },
  primaryAction: "Lock",
  produces: { type: "files", tokens: ["any"], arity: "one" },
  presets: [
    {
      slug: "encrypt-file",
      name: "Encrypt File",
      description: "Lock one file with AES-256-GCM and a passphrase into a portable .enc container.",
      category: "security",
      alsoIn: ["files"],
      keywords: [
        "encrypt file",
        "lock file",
        "password protect file",
        "aes encryption",
        "file lock",
      ],
      featured: true,
      copy: {
        example: "budget.xlsx → budget.xlsx.enc with your passphrase",
        howTo: [
          "Drop one file",
          "Type a passphrase you will still remember next year",
          "Lock it, then store the .enc file and the passphrase separately",
        ],
        faq: [
          {
            q: "Can Liteutils recover a forgotten passphrase?",
            a: "No. The passphrase is never stored or sent anywhere, and there is no recovery key.",
          },
          {
            q: "What encryption is used?",
            a: "AES-256-GCM with a key derived by PBKDF2-HMAC-SHA-256 at 100,000 rounds. The salt and nonce travel in the .enc container.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    passphrase: options["passphrase"] ?? "",
  }),
})
