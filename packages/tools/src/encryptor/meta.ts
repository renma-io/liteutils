import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_TEXT = "The launch code is 0421. Share it only with the desk."
const SAMPLE_PASSPHRASE = "paper lantern"
const SAMPLE_LOCKED =
  "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A=="

/**
 * Replaces the frozen `encrypt-text` and `decrypt-text` pages. Both presets
 * share one field set and the same `enc1:` wire format; the preset slug selects
 * the direction, exactly as the old `dir` option did.
 */
export const meta = defineMeta({
  id: "encryptor",
  kind: "compute",
  layout: "split-text",
  icon: "lock",
  output: "text",
  accepts: ["text"],
  nondeterministic: true,
  fields: {
    text: F.text("Text", "", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    passphrase: F.text("Passphrase", "", {
      hint: "The only key. There is no recovery if it is lost.",
      placeholder: "A phrase only you know",
    }),
  },
  presets: [
    {
      slug: "encrypt-text",
      name: "Encrypt Text",
      description:
        "Lock text into a passphrase-protected enc1 message that only the same passphrase can unlock.",
      category: "security",
      alsoIn: ["text"],
      keywords: ["encrypt text", "text lock", "aes gcm", "passphrase", "enc1"],
      legacySlugs: [],
      defaults: { text: SAMPLE_TEXT, passphrase: SAMPLE_PASSPHRASE },
      copy: {
        example: "The launch code is 0421 + paper lantern → enc1:…",
        howTo: [
          "Paste the text you want to protect",
          "Choose a passphrase you can keep; it is the only key",
          "Share the enc1 message and send the passphrase another way",
        ],
        faq: [
          {
            q: "Which cipher protects the message?",
            a: "The message is sealed with AES-256-GCM. The key is derived from your passphrase with PBKDF2-HMAC-SHA-256 and 100,000 rounds, and a fresh salt and nonce are used every time.",
          },
          {
            q: "Can this page read the message later?",
            a: "Yes, with Decrypt Text and the same passphrase. Nothing is stored: the ciphertext is the only thing that leaves this tab, and a lost passphrase cannot be recovered.",
          },
        ],
      },
    },
    {
      slug: "decrypt-text",
      name: "Decrypt Text",
      description:
        "Unlock an enc1 message with its passphrase and read the original text in this tab.",
      category: "security",
      alsoIn: ["text"],
      keywords: ["decrypt text", "text unlock", "enc1", "aes gcm", "passphrase"],
      legacySlugs: [],
      defaults: { text: SAMPLE_LOCKED, passphrase: SAMPLE_PASSPHRASE },
      copy: {
        example: "enc1:… + paper lantern → The launch code is 0421.",
        howTo: [
          "Paste the complete enc1 message, including the prefix",
          "Enter the passphrase that locked it",
          "Read or copy the recovered text",
        ],
        faq: [
          {
            q: "Why does the passphrase fail?",
            a: "The message is authenticated, so a wrong passphrase or a changed character makes decryption fail instead of returning damaged text. Check the passphrase and that the whole enc1 payload was pasted.",
          },
          {
            q: "Is the message uploaded?",
            a: "No. Decryption runs with the synchronous AES helper in this tab. The message and passphrase never enter the URL, a server or browser storage.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    text: options["text"] ?? "",
    passphrase: options["passphrase"] ?? "",
  }),
})
