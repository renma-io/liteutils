import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImFkbWluIjp0cnVlLCJpYXQiOjE3MzU2ODk2MDAsImV4cCI6MTc2NzIyNTYwMH0.uNqfhSOGUADCLg53k1iOwMkIVJqk0Xpw1XYpbbQntYE"
const INSPECT_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwiaWF0IjoxNzM1NjAzMjAwLCJleHAiOjE3MzU2ODk2MDB9.CclKnXr7e2G1Za8TMcqqLUh_lCmgdGJKLdwbveB-f2o"
const SAMPLE_SECRET = "liteutils-demo"

/**
 * One decoder implementation for the frozen Token Peek and Token Inspect
 * pages. Decoding uses the synchronous @noble HMAC helpers, so the signature
 * check never waits for WebCrypto and never leaves the tab.
 */
export const meta = defineMeta({
  id: "jwt-decoder",
  kind: "compute",
  layout: "split-text",
  icon: "terminal",
  output: "text",
  accepts: ["text", "json", "csv"],
  nondeterministic: true,
  fields: {
    text: F.text("JWT", "", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".json", ".csv"],
      placeholder: "Paste a JWT or a Bearer header",
    }),
    secret: F.text("HMAC secret (optional)", "", {
      hint: "Verifies HS256, HS384, or HS512 when supplied.",
      placeholder: "Shared secret",
    }),
  },
  presets: [
    {
      slug: "jwt-decoder",
      name: "JWT Decoder",
      description:
        "Decode a JWT header, payload and time claims, with an optional HS256, HS384 or HS512 signature check.",
      category: "developer",
      alsoIn: ["security"],
      keywords: ["jwt decoder", "decode jwt", "jwt claims", "jwt signature", "token peek"],
      legacySlugs: [],
      defaults: { text: SAMPLE_TOKEN, secret: SAMPLE_SECRET },
      copy: {
        example: "Bearer eyJhbGci… → HS256 header and Ada Lovelace claims",
        howTo: [
          "Paste the token, with or without a Bearer prefix",
          "Optionally add the shared HMAC secret",
          "Read the header, payload, time claims and signature result",
        ],
        faq: [
          {
            q: "Does the page need my signing secret?",
            a: "Only if you want the signature checked. Decoding the header and payload needs no secret, and an HS256, HS384 or HS512 signature can be verified locally with the shared secret.",
          },
          {
            q: "Does a valid signature mean the token is safe?",
            a: "No. A signature proves the token was signed with that secret, not that the issuer is trustworthy. Check the issuer, audience and expiry for your own system as well.",
          },
        ],
      },
    },
    {
      slug: "jwt-inspect",
      name: "Token Inspector",
      description:
        "Inspect JWT time claims, expiry and HMAC signature status in one structured receipt before using a token.",
      category: "security",
      icon: "lock",
      keywords: ["token inspector", "jwt expiry", "jwt claims", "token check", "hmac verify"],
      legacySlugs: [],
      defaults: { text: INSPECT_TOKEN, secret: SAMPLE_SECRET },
      copy: {
        example: "exp 1735689600 → expired, checked against your device clock",
        howTo: [
          "Paste the complete signed token",
          "Add the HMAC secret to check the signature",
          "Read the status, remaining seconds and structured claims",
        ],
        faq: [
          {
            q: "Which clock decides whether the token is expired?",
            a: "Your device clock at the moment the result is generated. A skewed clock can make a valid token look expired, so compare the checked-at time with the issuer when a result surprises you.",
          },
          {
            q: "What is in the signature result?",
            a: "The receipt says whether a secret was supplied, which algorithm was used and whether the HMAC matched. Non-HMAC algorithms are reported as not checked rather than guessed.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    text: options["text"] ?? "",
    secret: options["secret"] ?? "",
  }),
})
