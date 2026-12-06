import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen TOTP page. The implementation stays on the old
 * SHA-1, 30-second, 6-digit contract and reads the clock from the compute
 * context so prerender never shows a code and a test can pin an instant.
 */
export const meta = defineMeta({
  id: "totp-generator",
  kind: "compute",
  layout: "form",
  icon: "lock",
  output: "text",
  nondeterministic: true,
  fields: {
    secret: F.text("Base32 secret or otpauth link", "JBSWY3DPEHPK3PXP", {
      hint: "Paste the setup key or an otpauth://totp/ link.",
      placeholder: "JBSWY3DPEHPK3PXP",
    }),
  },
  presets: [
    {
      slug: "totp-generator",
      name: "2FA Code Generator (TOTP)",
      description:
        "Generate the current and next six-digit TOTP code from a Base32 secret or an otpauth link.",
      category: "security",
      alsoIn: ["developer"],
      keywords: [
        "totp generator",
        "2fa code",
        "authenticator code",
        "otpauth",
        "one time password",
      ],
      legacySlugs: [],
      defaults: { secret: "JBSWY3DPEHPK3PXP" },
      copy: {
        example: "JBSWY3DPEHPK3PXP → the current 6-digit code, then the next",
        howTo: [
          "Paste the Base32 setup key or a complete otpauth://totp/ link",
          "Read the current code and the seconds left in the window",
          "Use the next code when the current window is about to end",
        ],
        faq: [
          {
            q: "Are the codes generated offline?",
            a: "Yes. The secret and the device clock are combined in this tab with HMAC-SHA-1. No code, secret or timestamp is sent to a server.",
          },
          {
            q: "Why does the code not match my authenticator?",
            a: "The most common causes are a different secret, a device clock more than a few seconds off, or a service that uses a different period or digit count. This page follows the standard 30-second, six-digit TOTP profile.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    secret: options["secret"] ?? "JBSWY3DPEHPK3PXP",
  }),
})
