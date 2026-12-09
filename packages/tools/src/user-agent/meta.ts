import { F, defineMeta } from "@liteutils/toolkit"

/**
 * The current browser's user agent is device state, so the page opts out of
 * prerendering. Text fields never enter URL state, and the page makes no
 * request to a user-agent database.
 */
export const meta = defineMeta({
  id: "user-agent",
  kind: "compute",
  layout: "form",
  icon: "compass",
  nondeterministic: true,
  output: "text",
  fields: {
    agent: F.text("User agent", "", {
      multiline: true,
      mono: true,
      placeholder: "Leave empty to inspect this browser, or paste another user agent",
      hint: "Paste a header value from a bug report, or keep it empty to read this tab.",
    }),
    showDetails: F.toggle("Include this browser's settings", true, {
      hint: "Only added when the field is empty. The pasted string is never compared to your device.",
    }),
  },
  presets: [
    {
      slug: "user-agent",
      name: "User-Agent Inspector",
      description:
        "Parse a user-agent string into browser, engine, operating system and device, or inspect this browser.",
      category: "developer",
      keywords: [
        "user agent",
        "user-agent parser",
        "what is my browser",
        "browser detection",
        "ua string",
      ],
      copy: {
        example: "A Chrome user agent on Windows → Chrome, Blink, Windows 10/11, Desktop",
        howTo: [
          "Leave the field empty to inspect this tab, or paste a user-agent string",
          "Read the browser, engine, operating system and device",
          "Turn off the extra settings when you only care about the pasted string",
        ],
        faq: [
          {
            q: "Is the user agent always accurate?",
            a: "No. Browsers freeze and reduce it to protect privacy, and any client can send a different string. Treat the result as a claim, not proof of the browser.",
          },
          {
            q: "Does the page send the string anywhere?",
            a: "No. The parser is a local table of rules. The value is not added to the URL, stored, or sent to a detection service.",
          },
          {
            q: "Why does the Chrome version look frozen?",
            a: "Chrome sends a reduced minor version and a fixed platform token on many pages. The inspector reports what the string says rather than guessing the true build.",
          },
        ],
      },
    },
  ],
})
