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
    ]),
    length: F.number("Length", 20, {
      min: 4,
      max: 256,
      step: 1,
      unit: "characters",
      visibleWhen: { field: "mode", is: ["password"] },
    }),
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
