import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "font-pairing",
  kind: "compute",
  layout: "form",
  icon: "type",
  output: "text",
  fields: {
    mood: F.choice(
      "Mood",
      "editorial",
      [
        ["editorial", "Editorial"],
        ["modern", "Modern"],
        ["friendly", "Friendly"],
        ["technical", "Technical"],
      ],
      { control: "segmented", hint: "Three pairing directions for the page's voice." },
    ),
    headline: F.text("Headline", "Make it clear.", { maxLength: 80 }),
    body: F.text(
      "Body text",
      "A calm, readable pairing for a page that needs to be understood at a glance.",
      { multiline: true, maxLength: 240 },
    ),
    headingSize: F.number("Heading size", 48, {
      min: 24,
      max: 96,
      step: 1,
      unit: "px",
      control: "slider",
    }),
    bodySize: F.number("Body size", 18, {
      min: 12,
      max: 28,
      step: 1,
      unit: "px",
      control: "slider",
    }),
  },
  presets: [
    {
      slug: "font-pairing",
      name: "Font Pairing",
      description:
        "Preview three heading and body font pairings for a chosen mood, with copy-ready CSS stacks.",
      category: "design",
      keywords: [
        "font pairing",
        "font combinations",
        "heading and body fonts",
        "typography pairings",
        "css font stack",
      ],
      copy: {
        example: "Editorial + “Make it clear.” → three serif/sans pairings and their CSS variables",
        howTo: [
          "Choose the mood and type your headline and body copy",
          "Compare the three live specimens",
          "Copy the CSS custom properties for the pairing you like",
        ],
        faq: [
          {
            q: "Are these web fonts included?",
            a: "No. Each stack starts with a specific family and falls back to fonts already on the visitor's device, so the page ships no font files and makes no network request. Install the named fonts in your project when you want the exact look everywhere.",
          },
          {
            q: "Why do the specimens look different on another computer?",
            a: "A local font is only available when it is installed. The generic fallback keeps the layout readable, but the exact shapes can change; that is the trade-off of a zero-download preview.",
          },
          {
            q: "Which pairing should I pick?",
            a: "Match the voice first: editorial for long reading, modern for product pages, friendly for short human pages, technical for specifications. Then check contrast and size at the real body size, not just in the sample.",
          },
        ],
      },
    },
  ],
})
