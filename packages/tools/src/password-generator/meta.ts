import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

export const meta = defineMeta({
  id: "password-generator",
  kind: "compute",
  layout: "hero",
  icon: "key",
  output: "text",
  nondeterministic: true,
  fields: {
    mode: F.choice("Mode", "password", [
      ["password", "Password"],
      ["passphrase", "Passphrase"],
      ["charset", "Character set"],
    ]),
    length: F.number("Length", 20, {
      min: 4,
      max: 256,
      step: 1,
      unit: "characters",
      visibleWhen: { field: "mode", is: ["password", "charset"] },
    }),
    alphabet: F.choice(
      "Alphabet",
      "alphanumeric",
      [
        ["alphanumeric", "Letters + digits"],
        ["lowercase", "Lowercase letters"],
        ["uppercase", "Uppercase letters"],
        ["digits", "Digits"],
        ["hex", "Hex (0-9a-f)"],
        ["base64", "Base64 (A-Za-z0-9+/)"],
        ["base64url", "Base64 URL-safe (A-Za-z0-9-_)"],
      ],
      {
        hint: "The fixed symbol pool for a character-set token. Presets lock it.",
        visibleWhen: { field: "mode", is: ["charset"] },
      },
    ),
    uppercase: F.toggle("Uppercase", true, {
      visibleWhen: { field: "mode", is: ["password"] },
    }),
    lowercase: F.toggle("Lowercase", true, {
      visibleWhen: { field: "mode", is: ["password"] },
    }),
    digits: F.toggle("Digits", true, {
      visibleWhen: { field: "mode", is: ["password"] },
    }),
    symbols: F.toggle("Symbols", true, {
      visibleWhen: { field: "mode", is: ["password"] },
    }),
    excludeAmbiguous: F.toggle("Exclude ambiguous characters", false, {
      hint: "Skips characters like I, l, 1, O, 0 and o.",
      visibleWhen: { field: "mode", is: ["password"] },
    }),
    words: F.number("Words", 4, {
      min: 2,
      max: 16,
      step: 1,
      unit: "words",
      visibleWhen: { field: "mode", is: ["passphrase"] },
    }),
    separator: F.text("Separator", "-", {
      hint: "A hyphen, space, dot or no separator at all.",
      visibleWhen: { field: "mode", is: ["passphrase"] },
    }),
    capitalize: F.toggle("Capitalize each word", false, {
      visibleWhen: { field: "mode", is: ["passphrase"] },
    }),
  },
  presets: [
    {
      slug: "password-generator",
      name: "Password Generator",
      description:
        "Generate a strong random password with selectable character sets and an entropy estimate.",
      category: "security",
      keywords: ["password generator", "strong password", "random password", "entropy", "security"],
      featured: true,
      locked: { mode: "password" },
      defaults: {
        length: 20,
        uppercase: true,
        lowercase: true,
        digits: true,
        symbols: true,
        excludeAmbiguous: false,
      },
      copy: {
        example: "20 characters with all four sets → 129.5 bits, very strong",
        howTo: [
          "Pick the length and the character sets to include",
          "Turn on ambiguous exclusion if similar characters confuse you",
          "Copy the generated password and store it in a password manager",
        ],
        faq: [
          {
            q: "Is the password generated locally?",
            a: "Yes. Every character comes from the browser's cryptographic random source. Nothing is sent to a server or stored.",
          },
          {
            q: "How is the entropy figure calculated?",
            a: "It multiplies the length by the base-2 logarithm of the pool size. Excluding ambiguous characters shrinks the pool and lowers the figure slightly.",
          },
        ],
      },
    },
    {
      slug: "passphrase-generator",
      name: "Passphrase Generator",
      description:
        "Build a memorable passphrase from a 200-word list, with separator and capitalization options.",
      category: "security",
      keywords: [
        "passphrase generator",
        "diceware",
        "memorable password",
        "word password",
        "security",
      ],
      featured: true,
      locked: { mode: "passphrase" },
      defaults: { words: 4, separator: "-", capitalize: false },
      copy: {
        example: "4 words from a 200-word list → 30.6 bits, then add another word",
        howTo: [
          "Choose how many words the passphrase should contain",
          "Set a separator, or leave it empty to join the words together",
          "Capitalize the words if the account requires it, then copy the phrase",
        ],
        faq: [
          {
            q: "How many words should I use?",
            a: "Four words is the legacy default, but six or more gives a wider margin. Each added word contributes about 7.6 bits with this list.",
          },
          {
            q: "Is a passphrase stronger than a password?",
            a: "At the same length, a random password has more entropy. A passphrase trades some entropy for being easier to remember and type on a phone.",
          },
        ],
      },
    },
    {
      slug: "pin-generator",
      name: "PIN Generator",
      description:
        "Generate a numeric PIN of a chosen length with the browser's cryptographic random source.",
      category: "security",
      alsoIn: [],
      keywords: ["pin generator", "random pin", "numeric password", "security code"],
      locked: { mode: "charset", alphabet: "digits" },
      defaults: { length: 6 },
      copy: {
        example: "6 digits → 19.9 bits; use more digits for anything valuable",
        howTo: [
          "Choose how many digits the PIN should have",
          "Copy the generated digits into the device or account that needs them",
          "Use a longer PIN when the device allows it",
        ],
        faq: [
          {
            q: "How many digits should a PIN have?",
            a: "Six digits is the legacy default. Bank cards use four for compatibility, but a phone or app lock is better with six or more.",
          },
          {
            q: "Are the digits generated locally?",
            a: "Yes. Each digit comes from the browser's cryptographic random source and never leaves this tab.",
          },
        ],
      },
    },
    {
      slug: "random-base64",
      name: "Random Base64 / Key Generator",
      description:
        "Create a random Base64 key for tokens, salts and test secrets, with a chosen length.",
      category: "security",
      alsoIn: [],
      keywords: ["random base64", "base64 key", "random token", "api key", "security"],
      locked: { mode: "charset", alphabet: "base64" },
      defaults: { length: 32 },
      copy: {
        example: "32 symbols from a 64-character alphabet → 192.0 bits",
        howTo: [
          "Choose the key length in characters",
          "Generate and copy the Base64 string",
          "Store the key in a secret manager rather than in source control",
        ],
        faq: [
          {
            q: "Can this key be decoded?",
            a: "The string uses Base64 characters but is not a Base64 encoding of anything. It is just a random key drawn from that alphabet.",
          },
          {
            q: "How long should a random key be?",
            a: "32 characters gives 192 bits. Use at least that for API keys and session secrets, and longer when a service supports it.",
          },
        ],
      },
    },
    {
      slug: "random-hex",
      name: "Random Hex Generator",
      description:
        "Generate a lowercase hexadecimal key for IDs, hashes and test fixtures, at any length.",
      category: "security",
      alsoIn: [],
      keywords: ["random hex", "hex generator", "random key", "hex string", "security"],
      locked: { mode: "charset", alphabet: "hex" },
      defaults: { length: 32 },
      copy: {
        example: "32 hex characters → 128.0 bits",
        howTo: [
          "Pick a length in characters",
          "Generate the lowercase hexadecimal string",
          "Copy it into an ID field, a test fixture or a key store",
        ],
        faq: [
          {
            q: "Is the hex string a hash?",
            a: "No. It is random data written in hexadecimal, not the digest of any input. Use a hash tool when you need a deterministic digest.",
          },
          {
            q: "Why lowercase?",
            a: "Lowercase hex is the common form in URLs, filenames and configuration files, and it avoids case-only differences between systems.",
          },
        ],
      },
    },
    {
      slug: "random-string",
      name: "Random String Generator",
      description:
        "Make a random letters-and-digits string for IDs, nonces and placeholder secrets.",
      category: "developer",
      alsoIn: [],
      keywords: ["random string", "alphanumeric string", "random id", "nonce", "developer"],
      locked: { mode: "charset", alphabet: "alphanumeric" },
      defaults: { length: 24 },
      copy: {
        example: "24 letters and digits → 142.9 bits",
        howTo: [
          "Choose the string length",
          "Generate the letters-and-digits value",
          "Use it as an ID, nonce or local test secret",
        ],
        faq: [
          {
            q: "Does the string contain symbols?",
            a: "No. This preset uses upper- and lowercase letters plus digits, which keeps it safe in URLs, query strings and most ID fields.",
          },
          {
            q: "Is this suitable for a production secret?",
            a: "24 alphanumeric characters gives about 143 bits, which is strong. For a key that a service will store, prefer the Secret Key Generator's URL-safe output.",
          },
        ],
      },
    },
    {
      slug: "secret-generator",
      name: "Secret Key Generator",
      description:
        "Generate a high-entropy URL-safe secret key for APIs, sessions and local test credentials.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "secret key generator",
        "api secret",
        "url safe key",
        "random secret",
        "developer",
      ],
      locked: { mode: "charset", alphabet: "base64url" },
      defaults: { length: 32 },
      copy: {
        example: "32 URL-safe symbols → 192.0 bits",
        howTo: [
          "Choose the secret length",
          "Generate the URL-safe key",
          "Copy it into the service's secret store, never into a URL or a commit",
        ],
        faq: [
          {
            q: "Why URL-safe characters?",
            a: "The Base64 URL alphabet leaves out + and /, so the key can travel in a path, query string or environment value without escaping.",
          },
          {
            q: "How strong is a 32-character secret?",
            a: "The alphabet has 64 symbols, so 32 characters give 192 bits. That is well above the 128 bits usually recommended for a session secret.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => {
    if (legacySlug === "passphrase-generator") {
      return {
        mode: "passphrase",
        words: clamp(Math.trunc(numberOption(options["words"], 4)), 2, 16),
        separator: options["separator"] ?? "-",
        capitalize: asBoolean(options["capitalize"], false),
      }
    }
    return {
      mode: "password",
      length: clamp(Math.trunc(numberOption(options["length"], 20)), 4, 256),
      uppercase: asBoolean(options["uppercase"], true),
      lowercase: asBoolean(options["lowercase"], true),
      digits: asBoolean(options["digits"], true),
      symbols: asBoolean(options["symbols"], true),
      excludeAmbiguous: asBoolean(options["excludeAmbiguous"], false),
    }
  },
})
