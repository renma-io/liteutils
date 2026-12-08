import { F, defineMeta } from "@liteutils/toolkit"

const FIRST_VIEWPORT = 320
const LAST_VIEWPORT = 1440
const ROOT_SIZE = 16

/**
 * Both inventory rows are one fluid-type calculation: a minimum and maximum
 * size tied to a viewport range. The generator prints the CSS clamp() and the
 * exact linear function behind it. The design preset starts a little tighter
 * than the generic generator so it reads as a type scale rather than a demo.
 */
export const meta = defineMeta({
  id: "clamp-generator",
  kind: "compute",
  layout: "form",
  icon: "type",
  output: "css",
  fields: {
    minSize: F.number("Minimum size", 16, {
      min: 1,
      max: 400,
      step: 0.5,
      unit: "px",
      hint: "The smallest the text is allowed to get, used at or below the first viewport.",
    }),
    maxSize: F.number("Maximum size", 32, {
      min: 1,
      max: 400,
      step: 0.5,
      unit: "px",
      hint: "The largest the text is allowed to get, reached at the second viewport.",
    }),
    minViewport: F.number("From viewport width", FIRST_VIEWPORT, {
      min: 120,
      max: 4000,
      step: 10,
      unit: "px",
      hint: "Where the growth starts. Below this width the minimum applies.",
    }),
    maxViewport: F.number("To viewport width", LAST_VIEWPORT, {
      min: 120,
      max: 4000,
      step: 10,
      unit: "px",
      hint: "Where the growth ends. Above this width the maximum applies.",
    }),
    rootSize: F.number("Root font size", ROOT_SIZE, {
      min: 8,
      max: 32,
      step: 1,
      unit: "px",
      hint: "Used when the preferred value is written in rem. The browser default is 16 px.",
    }),
    outputUnit: F.choice(
      "Preferred unit",
      "rem",
      [
        ["rem", "rem"],
        ["px", "px"],
      ],
      { control: "segmented", hint: "The clamp bounds use the same unit as the preferred value." },
    ),
  },
  presets: [
    {
      slug: "clamp-generator",
      name: "CSS clamp() Generator",
      description:
        "Turn a minimum and maximum font size into a fluid CSS clamp() rule with the exact slope worked out.",
      category: "developer",
      keywords: [
        "css clamp generator",
        "fluid typography",
        "clamp calculator",
        "responsive font size",
        "css clamp font",
      ],
      copy: {
        example:
          "16 px to 32 px between 320 px and 1440 px → clamp(1rem, 0.714rem + 1.429vw, 2rem)",
        howTo: [
          "Enter the smallest and largest size the text should reach",
          "Set the two viewport widths where growth starts and stops",
          "Copy the clamp() rule or the matching font-size declaration",
        ],
        faq: [
          {
            q: "Why is there a calc() inside clamp()?",
            a: "clamp() needs a preferred value. The preferred value is a straight line: a fixed intercept plus a viewport term. Writing it as calc(intercept + slope vw) lets the browser interpolate between the two sizes instead of jumping at a breakpoint.",
          },
          {
            q: "Should the result be in rem or px?",
            a: "rem follows the visitor's browser font setting, so it is usually the better default. Px is useful when the design system fixes an exact root size. Both forms describe the same fluid range; only the units differ.",
          },
          {
            q: "What happens outside the viewport range?",
            a: "clamp() holds the minimum below the first width and the maximum above the second. That is the intended behaviour: the middle section scales, and the ends stay readable.",
          },
        ],
      },
    },
    {
      slug: "responsive-font-calculator",
      name: "Responsive Font Calculator",
      description:
        "Work out a responsive type size from a design range and copy a ready font-size declaration.",
      category: "design",
      keywords: [
        "responsive font calculator",
        "fluid type scale",
        "responsive typography",
        "font size viewport",
        "fluid font size",
      ],
      defaults: {
        minSize: 16,
        maxSize: 24,
        minViewport: FIRST_VIEWPORT,
        maxViewport: LAST_VIEWPORT,
      },
      copy: {
        example: "16 px at 320 px wide → 24 px at 1440 px wide scales smoothly between the two",
        howTo: [
          "Set the type size at the small and large ends of the design",
          "Choose the viewport range where the change should happen",
          "Copy the declaration into the stylesheet and test at both widths",
        ],
        faq: [
          {
            q: "Does this account for browser zoom?",
            a: "A rem-based rule follows the root font size, so zoom and the visitor's default text size both scale the result. A px-based rule still responds to the viewport but ignores the root text preference.",
          },
          {
            q: "How many steps should a type scale have?",
            a: "One clamp() covers one continuous range. For a multi-step scale, generate a rule per step and keep the same viewport range so the intervals line up rather than overlap.",
          },
        ],
      },
    },
  ],
})
