import { F, defineMeta } from "@liteutils/toolkit"

const BACKGROUND_OPTIONS = [
  ["dark", "Dark room"],
  ["light", "Light room"],
] as const

/**
 * A presentation is a live surface, not a file transform: the visitor turns
 * pages and can enter the browser's full-screen mode. There is no output file,
 * so the page stays out of recipes and stacks on purpose (`chain: false`).
 */
export const meta = defineMeta({
  id: "pdf-presentation",
  kind: "workspace",
  icon: "eye",
  chain: false,
  fields: {
    startPage: F.number("Start on page", 1, {
      min: 1,
      max: 5000,
      step: 1,
      hint: "The slide shown when the PDF opens.",
    }),
    background: F.choice("Backdrop", "dark", BACKGROUND_OPTIONS, {
      control: "segmented",
      hint: "A dark room keeps the slide bright; a light room matches a printed handout.",
    }),
    showPageNumber: F.toggle("Show page number", true, {
      hint: "The slide counter stays in the workspace, not on the exported PDF.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "pdf",
  presets: [
    {
      slug: "pdf-presentation",
      name: "PDF Presentation Mode",
      description:
        "Present a PDF as full-screen slides with keyboard page turns, entirely in this tab.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf presentation",
        "present pdf",
        "pdf slideshow",
        "fullscreen pdf",
        "pdf presenter",
      ],
      defaults: { startPage: 1, background: "dark", showPageNumber: true },
      copy: {
        example: "a three-page handout → page 1 on a dark slide, ArrowRight → page 2",
        howTo: [
          "Drop a PDF; the first slide is rendered locally",
          "Use the arrow keys or the Previous and Next buttons to move",
          "Choose Full screen for a room, then Escape to leave it",
        ],
        faq: [
          {
            q: "Does full screen hide the browser controls?",
            a: "It asks the browser for its full-screen mode. The browser may still show a small exit hint, and Escape or the browser's own control leaves full screen.",
          },
          {
            q: "Can I present a password-protected PDF?",
            a: "Not directly. Save an unlocked copy first; the page can only render a PDF it can open without a password.",
          },
          {
            q: "Are the slides editable or exported?",
            a: "No. This page is a local viewer: it renders each page as an image and never changes the PDF. Use the PDF editor or page tools when you need a new file.",
          },
        ],
      },
    },
  ],
})
