import { defineMeta } from "@liteutils/toolkit"

/**
 * This page describes the current tab, so it is not a transform and cannot be
 * a recipe step: `chain: false` keeps a device fingerprint out of saved chains
 * and shared recipe links. `nondeterministic` keeps the build machine's values
 * out of the prerendered HTML.
 */
export const meta = defineMeta({
  id: "browser-info",
  kind: "compute",
  layout: "form",
  icon: "compass",
  nondeterministic: true,
  chain: false,
  fields: {},
  presets: [
    {
      slug: "browser-info",
      name: "Browser Info",
      description:
        "See the browser, screen, language and privacy settings this tab reports, without sending anything.",
      category: "developer",
      keywords: [
        "browser info",
        "what is my browser",
        "screen resolution",
        "user agent",
        "browser settings",
      ],
      copy: {
        example: "A 1440 × 900 window on a 1920 × 1080 screen → both sizes and the pixel ratio",
        howTo: [
          "Open the page; the values are read from this tab",
          "Compare the viewport, screen and pixel ratio when a layout looks wrong",
          "Copy the summary when a support form asks for browser details",
        ],
        faq: [
          {
            q: "Is anything sent to a server?",
            a: "No. The page reads navigator and screen in this tab and draws the answer here. There is no request, account or analytics call.",
          },
          {
            q: "Why can the viewport and screen sizes differ?",
            a: "The screen is the physical display size, while the viewport is the part of the page the browser gives the site. Toolbars, zoom and window size change the viewport.",
          },
          {
            q: "Why does the page skip the prerendered result?",
            a: "A build server has different browser values from your device. The tool marks itself nondeterministic so the static HTML cannot show the build machine's screen as if it were yours.",
          },
        ],
      },
    },
  ],
})
