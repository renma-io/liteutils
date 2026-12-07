import { F, defineMeta, type ValuesOf } from "@liteutils/toolkit"

/**
 * One compute implementation serves the seven CSS generator inventory pages.
 * Each preset locks the `generator` field and changes only presentation
 * values. Every answer is a complete stylesheet built in this tab: no image
 * request, font download, network call or `eval` is involved.
 */
export const meta = defineMeta({
  id: "css-generator",
  kind: "compute",
  layout: "form",
  icon: "palette",
  output: "css",
  fields: {
    generator: F.choice(
      "Generator",
      "blob",
      [
        ["blob", "Blob shapes"],
        ["button", "Buttons"],
        ["noise", "Noise textures"],
        ["glassmorphism", "Glassmorphism cards"],
        ["neo-brutalism", "Neo-brutalist cards"],
        ["neumorphism", "Neumorphic cards"],
        ["text-shadow", "Text shadows"],
      ],
      {
        control: "select",
        hint: "Each preset locks its own generator; the remaining fields adapt to it.",
      },
    ),
    className: F.text("Class name", "css-art", {
      maxLength: 64,
      hint: "Letters, numbers, dashes and underscores; other characters are reduced to a safe dash.",
    }),
    baseColor: F.color("Base color", "#7C3AED", {
      hint: "Blob fill, button or card background, noise backing color, neumorphic surface or text color.",
    }),
    inkColor: F.color("Ink color", "#111827", {
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      },
      hint: "Text, border and shadow color. Derived tints keep the chosen hue.",
    }),
    radius: F.number("Corner radius", 20, {
      min: 0,
      max: 120,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      },
    }),
    size: F.number("Size", 240, {
      min: 48,
      max: 640,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["blob", "noise", "glassmorphism", "neo-brutalism", "neumorphism"],
      },
    }),
    paddingX: F.number("Horizontal padding", 24, {
      min: 0,
      max: 96,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      },
    }),
    paddingY: F.number("Vertical padding", 14, {
      min: 0,
      max: 96,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      },
    }),
    borderWidth: F.number("Border width", 2, {
      min: 0,
      max: 12,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism"],
      },
    }),
    shadowX: F.number("Shadow X", 0, {
      min: -48,
      max: 48,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      },
    }),
    shadowY: F.number("Shadow Y", 6, {
      min: -48,
      max: 48,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      },
    }),
    shadowBlur: F.number("Shadow blur", 12, {
      min: 0,
      max: 80,
      step: 1,
      unit: "px",
      visibleWhen: {
        field: "generator",
        is: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      },
    }),
    opacity: F.number("Tint / noise opacity", 18, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      hint: "Used by the glass tint and the noise texture.",
      visibleWhen: { field: "generator", is: ["glassmorphism", "noise"] },
    }),
    blur: F.number("Backdrop blur", 16, {
      min: 0,
      max: 64,
      step: 1,
      unit: "px",
      hint: "The backdrop-filter radius for the glass card.",
      visibleWhen: { field: "generator", is: ["glassmorphism"] },
    }),
    blobSeed: F.number("Blob seed", 7, {
      min: 1,
      max: 9999,
      step: 1,
      hint: "The same seed and variation always produce the same eight radii.",
      visibleWhen: { field: "generator", is: ["blob"] },
    }),
    blobVariation: F.number("Blob variation", 35, {
      min: 0,
      max: 50,
      step: 1,
      unit: "%",
      hint: "0% gives even 50% radii; 50% can reach the edge of the box.",
      visibleWhen: { field: "generator", is: ["blob"] },
    }),
    noiseFrequency: F.number("Noise frequency", 0.8, {
      min: 0.05,
      max: 2,
      step: 0.05,
      hint: "The SVG feTurbulence baseFrequency, rounded to two decimals.",
      visibleWhen: { field: "generator", is: ["noise"] },
    }),
    noiseOctaves: F.number("Noise octaves", 3, {
      min: 1,
      max: 5,
      step: 1,
      visibleWhen: { field: "generator", is: ["noise"] },
    }),
    noiseSeed: F.number("Noise seed", 4, {
      min: 0,
      max: 9999,
      step: 1,
      hint: "Changing the seed changes the deterministic grain pattern.",
      visibleWhen: { field: "generator", is: ["noise"] },
    }),
    layers: F.number("Shadow layers", 4, {
      min: 1,
      max: 8,
      step: 1,
      hint: "Each layer steps the offset and fades the shadow tint.",
      visibleWhen: { field: "generator", is: ["text-shadow"] },
    }),
  },
  presets: [
    {
      slug: "css-blob-generator",
      name: "CSS Blob Generator",
      description:
        "Create an organic blob shape with a deterministic border-radius you can copy into any stylesheet.",
      category: "design",
      alsoIn: [],
      keywords: ["css blob", "blob generator", "organic shape", "border radius blob", "css shape"],
      defaults: {
        generator: "blob",
        className: "blob",
        baseColor: "#7C3AED",
        size: 240,
        blobSeed: 7,
        blobVariation: 35,
      },
      locked: { generator: "blob" },
      copy: {
        example: "seed 7 · 35% variation → eight border-radius percentages on both axes",
        howTo: [
          "Pick a base color and an even preview size",
          "Set a seed and the variation you want around 50%",
          "Copy the finished .blob rule into your stylesheet",
        ],
        faq: [
          {
            q: "Why does the same seed always give the same blob?",
            a: "The eight percentages come from a small deterministic PRNG seeded by the number you choose. Nothing uses the clock, the browser or a random server value, so a copy is reproducible.",
          },
          {
            q: "What does the variation control change?",
            a: "It is the distance each radius may move from 50%. At 0% every corner is an even 50%; at 50% a radius can reach the edge of the box. Values are clamped so the result is always a valid percentage.",
          },
        ],
      },
    },
    {
      slug: "css-button-generator",
      name: "CSS Button Generator",
      description:
        "Style a complete CSS button with padding, border, radius, hover, active and focus states.",
      category: "design",
      alsoIn: [],
      keywords: ["css button", "button generator", "css button style", "hover button", "css ui"],
      defaults: {
        generator: "button",
        className: "button",
        baseColor: "#F4A261",
        inkColor: "#111111",
        radius: 12,
        paddingX: 24,
        paddingY: 12,
        borderWidth: 2,
        shadowX: 0,
        shadowY: 6,
        shadowBlur: 0,
      },
      locked: { generator: "button" },
      copy: {
        example: "12px radius · 0 6px 0 #111111 → a complete .button ruleset",
        howTo: [
          "Set the button and ink colors",
          "Adjust padding, border, radius and the shadow offset",
          "Copy the base, hover, active and focus-visible rules",
        ],
        faq: [
          {
            q: "Does the button rely on a framework?",
            a: "No. The output is plain CSS with font: inherit, so it takes the type and spacing of whatever form or page contains it.",
          },
          {
            q: "Are the hover and active shadows calculated?",
            a: "Yes. Hover lifts the shadow by two pixels and active drops it by four, clamped to the same safe range as the input. A zero-blur shadow stays crisp.",
          },
        ],
      },
    },
    {
      slug: "css-noise-generator",
      name: "CSS Noise Generator",
      description:
        "Generate a deterministic SVG noise texture as a CSS data URI, with no image file or request.",
      category: "design",
      alsoIn: [],
      keywords: ["css noise", "noise texture", "svg noise", "grain texture", "css background"],
      defaults: {
        generator: "noise",
        className: "noise",
        baseColor: "#F4F0E8",
        size: 240,
        noiseFrequency: 0.8,
        noiseOctaves: 3,
        noiseSeed: 4,
        opacity: 18,
      },
      locked: { generator: "noise" },
      copy: {
        example: "seed 4 · 0.80 frequency → a repeatable data:image/svg+xml background",
        howTo: [
          "Set the tile size, frequency and octaves",
          "Choose a seed and the grain opacity",
          "Copy the background rule; the SVG travels inside the CSS value",
        ],
        faq: [
          {
            q: "Is an image file downloaded?",
            a: "No. The feTurbulence filter is serialised as a percent-encoded SVG data URI inside the background-image declaration, so the texture is part of the copied CSS.",
          },
          {
            q: "Can I reproduce a texture exactly?",
            a: "Yes. The seed, frequency, octaves, tile size and opacity fully determine the SVG and its encoded data URI on every device.",
          },
        ],
      },
    },
    {
      slug: "glassmorphism-generator",
      name: "Glassmorphism Generator",
      description:
        "Build a frosted glass card with a tinted background, backdrop blur, border and soft shadow.",
      category: "design",
      alsoIn: [],
      keywords: ["glassmorphism", "glass card", "frosted glass css", "backdrop filter", "css card"],
      defaults: {
        generator: "glassmorphism",
        className: "glass-card",
        baseColor: "#FFFFFF",
        inkColor: "#1F2937",
        radius: 24,
        size: 320,
        paddingX: 28,
        paddingY: 24,
        borderWidth: 1,
        shadowY: 18,
        shadowBlur: 40,
        opacity: 18,
        blur: 16,
      },
      locked: { generator: "glassmorphism" },
      copy: {
        example: "rgba(255, 255, 255, 0.18) tint · 16px blur → a frosted .glass-card",
        howTo: [
          "Choose the tint and ink colors",
          "Set the tint opacity and the backdrop blur radius",
          "Copy the card rule; the border is a brighter tint of the same color",
        ],
        faq: [
          {
            q: "What is the difference between the two blur controls?",
            a: "Backdrop blur is the frosted-glass strength. Shadow blur softens the box-shadow behind the card. They are independent and both clamp to their documented ranges.",
          },
          {
            q: "Is the glass effect applied with an image?",
            a: "No. It is a semi-transparent background plus backdrop-filter and -webkit-backdrop-filter, so it adapts to whatever sits behind the card.",
          },
        ],
      },
    },
    {
      slug: "neo-brutalism-generator",
      name: "Neo-Brutalism Generator",
      description:
        "Make a neo-brutalist card with a thick border, flat color and hard offset shadow.",
      category: "design",
      alsoIn: [],
      keywords: ["neo brutalism", "brutalist css", "hard shadow", "css card", "flat design"],
      defaults: {
        generator: "neo-brutalism",
        className: "brutal-card",
        baseColor: "#FFDE59",
        inkColor: "#111111",
        radius: 0,
        size: 320,
        paddingX: 28,
        paddingY: 24,
        borderWidth: 3,
        shadowX: 8,
        shadowY: 8,
        shadowBlur: 0,
      },
      locked: { generator: "neo-brutalism" },
      copy: {
        example: "8px offset · 3px border → a hard-shadow .brutal-card",
        howTo: [
          "Pick a loud base color and a dark ink",
          "Set the border, radius and shadow offset",
          "Copy the card rule and its hover lift",
        ],
        faq: [
          {
            q: "How do I keep the shadow hard?",
            a: "Leave Shadow blur at 0. The offset is then drawn as a flat slab. Raising the blur turns the same rule into a softer retro shadow.",
          },
          {
            q: "Can I remove the border?",
            a: "Yes. Set Border width to 0 and the declaration becomes border: 0, while the offset shadow and hover motion stay intact.",
          },
        ],
      },
    },
    {
      slug: "neumorphism-generator",
      name: "Neumorphism Generator",
      description:
        "Generate a soft neumorphic card with paired light and dark shadows and a pressed state.",
      category: "design",
      alsoIn: [],
      keywords: ["neumorphism", "soft ui", "neumorphic css", "css card", "soft shadow"],
      defaults: {
        generator: "neumorphism",
        className: "soft-card",
        baseColor: "#E0E5EC",
        inkColor: "#4B5563",
        radius: 24,
        size: 320,
        paddingX: 28,
        paddingY: 24,
        shadowX: 8,
        shadowY: 8,
        shadowBlur: 20,
      },
      locked: { generator: "neumorphism" },
      copy: {
        example: "8px offset · 20px blur → paired #FFFFFF and #A3B1C6 shadows",
        howTo: [
          "Choose a mid-tone surface color",
          "Set the offset and blur shared by both shadows",
          "Copy the resting and pressed card rules",
        ],
        faq: [
          {
            q: "Where do the light and dark colors come from?",
            a: "They are mixed from your base color toward white and black, so the two shadows keep the surface hue instead of looking grey.",
          },
          {
            q: "Why is there a pressed state?",
            a: "The same two shadows are repeated with inset on :active. That makes the card look pressed into the surface instead of floating above it.",
          },
        ],
      },
    },
    {
      slug: "text-shadow-generator",
      name: "Text Shadow Generator",
      description:
        "Stack layered text shadows with controlled offsets, blur and a fading shadow color.",
      category: "design",
      alsoIn: [],
      keywords: [
        "text shadow",
        "css text shadow",
        "layered shadow",
        "css typography",
        "text effect",
      ],
      defaults: {
        generator: "text-shadow",
        className: "headline",
        baseColor: "#1F2937",
        inkColor: "#F4A261",
        shadowX: 2,
        shadowY: 2,
        shadowBlur: 0,
        layers: 4,
      },
      locked: { generator: "text-shadow" },
      copy: {
        example: "2px offset · 4 layers → stacked text-shadow with a fading tint",
        howTo: [
          "Set the text and shadow colors",
          "Choose the offset, blur and number of layers",
          "Copy the headline rule into your stylesheet",
        ],
        faq: [
          {
            q: "How are the layers stacked?",
            a: "Each layer multiplies the offset by its position and fades the shadow tint from full strength toward 40%, so the nearest shadow stays crisp and the far ones recede.",
          },
          {
            q: "What happens with zero offsets?",
            a: "The declaration stays valid: every layer becomes 0 0 blur color. A zero blur then produces a clean, repeatable stack with no invisible or malformed values.",
          },
        ],
      },
    },
  ],
})

export type CssValues = ValuesOf<typeof meta.fields>

export const EXPECTED_PRESET_SLUGS = [
  "css-blob-generator",
  "css-button-generator",
  "css-noise-generator",
  "glassmorphism-generator",
  "neo-brutalism-generator",
  "neumorphism-generator",
  "text-shadow-generator",
] as const
