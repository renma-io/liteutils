import { F, defineMeta } from "@liteutils/toolkit"

const ALGORITHMS = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const
type Algorithm = (typeof ALGORITHMS)[number]

const ALIASES: Readonly<Record<string, Algorithm>> = {
  "SHA-1": "SHA-1",
  SHA1: "SHA-1",
  "SHA-256": "SHA-256",
  SHA256: "SHA-256",
  "SHA-384": "SHA-384",
  SHA384: "SHA-384",
  "SHA-512": "SHA-512",
  SHA512: "SHA-512",
}

const algorithmOption = (value: string | undefined): Algorithm =>
  ALIASES[(value ?? "SHA-256").trim().toUpperCase()] ?? "SHA-256"

const sourceOption = (value: string | undefined): "auto" | "file" | "text" => {
  const normal = (value ?? "auto").trim().toLowerCase()
  return normal === "file" || normal === "text" ? normal : "auto"
}

/**
 * Replaces the frozen Hash Generator. The algorithm names, `source`, `secret`
 * and text/file choice keep their old ids and defaults; the text field carries
 * what the legacy page read from its pipeline input.
 */
export const meta = defineMeta({
  id: "hash-generate",
  kind: "job",
  icon: "hash",
  fields: {
    source: F.choice(
      "Input",
      "auto",
      [
        ["auto", "Auto"],
        ["text", "Text"],
        ["file", "File"],
      ],
      { control: "segmented" },
    ),
    text: F.text("Text", "", {
      multiline: true,
      mono: true,
      placeholder: "Text to hash when no file is staged",
    }),
    algorithm: F.choice(
      "Algorithm",
      "SHA-256",
      [
        ["SHA-1", "SHA-1"],
        ["SHA-256", "SHA-256"],
        ["SHA-384", "SHA-384"],
        ["SHA-512", "SHA-512"],
      ],
    ),
    secret: F.text("HMAC secret", "", {
      hint: "Optional. When set, the result is an HMAC keyed with this secret.",
    }),
  },
  accepts: {
    tokens: [],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 0,
  },
  primaryAction: "Hash",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "hash-generate",
      name: "Hash Generator",
      description: "Hash text or a file with SHA-1, SHA-256, SHA-384 or SHA-512, optionally as HMAC.",
      category: "developer",
      alsoIn: ["security"],
      keywords: [
        "hash generator",
        "sha256",
        "sha512",
        "checksum",
        "hmac",
        "file hash",
      ],
      featured: true,
      copy: {
        example: "SHA-256 of “hello” → 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        howTo: [
          "Paste text, or drop one file, and pick Auto to use the file when one is staged",
          "Choose an algorithm; add a secret only when the receiver expects an HMAC",
          "Copy the hex digest",
        ],
        faq: [
          {
            q: "What is the difference between a hash and an HMAC?",
            a: "A plain hash anyone can compute from the input. An HMAC mixes in a secret key, so only someone with that key can reproduce the value.",
          },
          {
            q: "Can I reverse a hash?",
            a: "No. Hashes are one-way; compare a new digest with the expected value instead of trying to recover the input.",
          },
        ],
      },
    },
    {
      slug: "hash-generator",
      name: "Text Hash Generator",
      description:
        "Hash typed text with SHA-1, SHA-256, SHA-384 or SHA-512 and copy the hex digest.",
      category: "developer",
      alsoIn: ["security"],
      keywords: ["text hash", "sha256 text", "hash online", "string checksum", "hmac text"],
      defaults: { source: "text", text: "hello" },
      copy: {
        example: "SHA-256 of “hello” → 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        howTo: [
          "Type or paste the text to hash",
          "Choose SHA-256 for most checks, or another digest when the receiver asks for it",
          "Copy the hex digest; no file or text leaves the tab",
        ],
        faq: [
          {
            q: "Should I use a hash or an HMAC here?",
            a: "Use a plain hash to compare file contents or short strings. Add a secret only when both sides share a key and expect an HMAC value.",
          },
          {
            q: "What does the byte count mean?",
            a: "It is the UTF-8 size of the text that was hashed, not the number of characters. Accents and emoji take more than one byte.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    source: sourceOption(options["source"]),
    algorithm: algorithmOption(options["algorithm"]),
    secret: options["secret"] ?? "",
  }),
})
