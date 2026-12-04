import {
  checkboxField,
  numberField,
  options,
  selectField,
  textField,
} from "./_helpers.mjs"

export default {
  "password-generator": {
    inputMode: "text",
    fields: [
      numberField("length", "Length", 20, { min: 4, max: 256, step: 1, unit: "chars" }),
      checkboxField("uppercase", "Uppercase", true),
      checkboxField("lowercase", "Lowercase", true),
      checkboxField("digits", "Digits", true),
      checkboxField("symbols", "Symbols", true),
      checkboxField("excludeAmbiguous", "Exclude ambiguous characters", false, {
        hint: "Skips characters like I, l, 1, O, 0, and o.",
      }),
    ],
    exampleInput: {
      length: "20",
      uppercase: "true",
      lowercase: "true",
      digits: "true",
      symbols: "true",
      excludeAmbiguous: "false",
      text: "Generate a strong password",
    },
    keywords: ["password", "random", "entropy", "generator", "security"],
    featured: true,
  },
  "passphrase-generator": {
    inputMode: "text",
    fields: [
      numberField("words", "Words", 4, { min: 2, max: 16, step: 1 }),
      textField("separator", "Separator", "-", {
        hint: "Use a hyphen, space, dot, or no separator at all.",
      }),
      checkboxField("capitalize", "Capitalize each word", false),
    ],
    exampleInput: {
      words: "4",
      separator: "-",
      capitalize: "false",
      text: "Generate a memorable passphrase",
    },
    keywords: ["passphrase", "diceware", "words", "memorable", "security"],
  },
  "uuid-generator": {
    inputMode: "text",
    fields: [
      selectField(
        "version",
        "Version",
        "v4",
        options(["v4", "v4 — random"], ["v7", "v7 — time-ordered"]),
      ),
      numberField("count", "How many", 5, { min: 1, max: 100, step: 1 }),
    ],
    exampleInput: {
      version: "v4",
      count: "5",
      text: "Generate UUIDs",
    },
    keywords: ["uuid", "guid", "v4", "v7", "identifier"],
  },
  "encrypt-text": {
    inputMode: "text",
    fields: [
      textField("passphrase", "Passphrase", "", {
        hint: "The only key. There is no recovery if it is lost.",
        placeholder: "A phrase only you know",
      }),
    ],
    exampleInput: {
      passphrase: "paper lantern",
      text: "The launch code is 0421. Share it only with the desk.",
    },
    keywords: ["encrypt", "aes", "gcm", "password", "text", "lock"],
  },
  "decrypt-text": {
    inputMode: "text",
    fields: [
      textField("passphrase", "Passphrase", "", {
        hint: "Use the same passphrase that locked the message.",
        placeholder: "The passphrase used to lock it",
      }),
    ],
    exampleInput: {
      passphrase: "paper lantern",
      text: "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A==",
    },
    keywords: ["decrypt", "unlock", "aes", "gcm", "text", "passphrase"],
  },
  "encrypt-file": {
    inputMode: "files",
    acceptMimes: ["*/*"],
    acceptExtensions: [],
    sample: "text",
    fields: [
      textField("passphrase", "Passphrase", "", {
        hint: "The only key. Store it somewhere safe.",
        placeholder: "A phrase only you know",
      }),
    ],
    exampleInput: {
      passphrase: "paper lantern",
    },
    keywords: ["encrypt", "file", "aes", "lock", "password"],
  },
  "decrypt-file": {
    inputMode: "files",
    acceptMimes: ["application/octet-stream", "text/plain"],
    acceptExtensions: [".enc"],
    sample: "encrypted",
    fields: [
      textField("passphrase", "Passphrase", "", {
        hint: "Use the passphrase that locked the file.",
        placeholder: "The passphrase used to lock it",
      }),
    ],
    exampleInput: {
      passphrase: "paper lantern",
    },
    keywords: ["decrypt", "unlock", "file", "aes", "enc"],
  },
  "exif-viewer": {
    inputMode: "files",
    acceptMimes: ["image/jpeg", "image/png"],
    acceptExtensions: [".jpg", ".jpeg", ".png"],
    sample: "image",
    fields: [],
    exampleInput: {},
    keywords: ["exif", "metadata", "camera", "gps", "photo", "privacy"],
  },
  "exif-remover": {
    inputMode: "files",
    acceptMimes: ["image/jpeg", "image/png"],
    acceptExtensions: [".jpg", ".jpeg", ".png"],
    sample: "image",
    fields: [],
    exampleInput: {},
    keywords: ["exif", "metadata", "strip", "gps", "photo", "privacy"],
  },
  "jwt-inspect": {
    inputMode: "text",
    fields: [
      textField("secret", "HMAC secret (optional)", "", {
        hint: "Checks HS256, HS384, or HS512 signatures. Leave blank to only decode.",
        placeholder: "Shared secret",
      }),
    ],
    exampleInput: {
      secret: "liteutils-demo",
      text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwiaWF0IjoxNzM1NjAzMjAwLCJleHAiOjE3MzU2ODk2MDB9.CclKnXr7e2G1Za8TMcqqLUh_lCmgdGJKLdwbveB-f2o",
    },
    keywords: ["jwt", "token", "claims", "expiry", "hmac", "decode"],
  },
  "totp-generator": {
    inputMode: "text",
    fields: [
      textField("secret", "Base32 secret or otpauth link", "JBSWY3DPEHPK3PXP", {
        hint: "Paste the setup key or an otpauth://totp/ link.",
        placeholder: "JBSWY3DPEHPK3PXP",
      }),
    ],
    exampleInput: {
      secret: "JBSWY3DPEHPK3PXP",
      text: "Generate a current TOTP code",
    },
    keywords: ["totp", "2fa", "otp", "authenticator", "otpauth", "code"],
    capabilities: ["local-only", "live-clock"],
  },
  "text-redactor": {
    inputMode: "text",
    fields: [
      checkboxField("redactEmails", "Email addresses", true),
      checkboxField("redactPhones", "Phone numbers", true),
      checkboxField("redactCards", "Card numbers", true),
      checkboxField("redactNames", "Names", true),
    ],
    exampleInput: {
      redactEmails: "true",
      redactPhones: "true",
      redactCards: "true",
      redactNames: "true",
      text: "Ada Lovelace can be reached at ada@example.com or +1 202 555 0147.\nCard on file: 4111 1111 1111 1111.",
    },
    keywords: ["redact", "redactor", "email", "phone", "card", "name", "privacy"],
  },
}
