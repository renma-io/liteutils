import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_PAYLOAD = JSON.stringify(
  { sub: "1234567890", name: "Ada Lovelace", admin: true },
  null,
  2,
)

/**
 * Tokens and signing keys must never reach a saved chain, a share link or a
 * prerendered page. The text fields are already excluded from URL state and
 * the secret field is masked and left out of share links; `chain: false` adds
 * the recipe and stack opt-out, and `nondeterministic` keeps the default token
 * out of the static HTML.
 */
export const meta = defineMeta({
  id: "jwt-generator",
  kind: "compute",
  layout: "form",
  icon: "key",
  nondeterministic: true,
  chain: false,
  fields: {
    algorithm: F.choice(
      "Algorithm",
      "HS256",
      [
        ["HS256", "HS256 · HMAC-SHA-256"],
        ["HS384", "HS384 · HMAC-SHA-384"],
        ["HS512", "HS512 · HMAC-SHA-512"],
      ],
      { control: "select" },
    ),
    payload: F.text("Payload (JSON)", SAMPLE_PAYLOAD, {
      multiline: true,
      mono: true,
      hint: "A JSON object. Numbers such as exp and iat are passed through as you write them.",
    }),
    secret: F.text("Signing secret", "local-demo-secret", {
      secret: true,
      hint: "The key stays in this tab. Use a long random value for anything real.",
    }),
  },
  presets: [
    {
      slug: "jwt-generator",
      name: "JWT Generator / Signer",
      description:
        "Sign a JSON payload as an HS256, HS384 or HS512 JWT with a key that never leaves this tab.",
      category: "developer",
      alsoIn: ["security"],
      keywords: ["jwt generator", "jwt signer", "hs256 token", "json web token", "sign jwt online"],
      copy: {
        example: "A JSON payload and the demo key → one compact HS256 token with three segments",
        howTo: [
          "Paste a JSON object into the payload field",
          "Choose HS256, HS384 or HS512 and enter the shared signing secret",
          "Copy the token, then keep the secret out of the same message",
        ],
        faq: [
          {
            q: "Is my signing key uploaded or saved?",
            a: "No. The key is masked in the field, is never written to the URL, and is not part of any recipe or receipt. The token is computed locally with the page already loaded.",
          },
          {
            q: "Why only HMAC algorithms?",
            a: "HS256, HS384 and HS512 need one shared secret and run synchronously in the browser. RS256 and ES256 need a private key and a key-pair workflow that belongs in a dedicated key tool.",
          },
          {
            q: "Can I decode or verify the token here?",
            a: "This page signs. Use the JWT Decoder to inspect the header and payload of a token you already have.",
          },
        ],
      },
    },
  ],
})
