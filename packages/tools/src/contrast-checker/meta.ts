import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "contrast-checker",
  kind: "compute",
  layout: "form",
  icon: "contrast",
  output: "text",
  fields: {
    foreground: F.color("Text color", "#111111"),
    background: F.color("Background", "#F4F0E8"),
  },
  presets: [
    {
      slug: "contrast-checker",
      name: "Contrast Checker",
      description:
        "Check a text and background pair against WCAG 2.1 AA and AAA contrast rules for normal text, large text and controls.",
      category: "design",
      alsoIn: ["developer"],
      keywords: ["contrast checker", "wcag contrast", "accessibility", "aa aaa", "color contrast"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "#111111 on #F4F0E8 → 16.61:1, AA and AAA pass",
        howTo: [
          "Pick the text color and the background color",
          "Read the ratio and the AA and AAA results",
          "Raise the contrast until the rules you need pass",
        ],
        faq: [
          {
            q: "Which WCAG version is used?",
            a: "WCAG 2.1. The ratio uses relative luminance in sRGB, the same calculation browsers and accessibility audits use.",
          },
          {
            q: "What counts as large text?",
            a: "Text at 18pt, or 14pt when bold, may use the lower 3:1 threshold for AA. Smaller text needs 4.5:1.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const foreground = options["foreground"]
    const background = options["background"]
    return {
      foreground:
        foreground === undefined || foreground.trim().length === 0 ? "#111111" : foreground,
      background:
        background === undefined || background.trim().length === 0 ? "#F4F0E8" : background,
    }
  },
})
