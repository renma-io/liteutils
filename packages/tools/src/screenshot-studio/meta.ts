import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_PADDING = 24
const DEFAULT_BACKGROUND = "#F4F0E8"
const DEFAULT_CAPTION = "Made with Liteutils"
const DEFAULT_RADIUS = 12
const DEFAULT_FRAME = "none"

const FRAME_OPTIONS = [
  ["none", "No frame"],
  ["browser", "Browser window"],
  ["laptop", "Laptop"],
  ["phone", "Phone"],
  ["macos", "macOS window"],
  ["windows", "Windows window"],
] as const
type Frame = (typeof FRAME_OPTIONS)[number][0]

const frameOption = (value: string | undefined): Frame =>
  FRAME_OPTIONS.find(([frame]) => frame === value?.trim())?.[0] ?? DEFAULT_FRAME

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const hexOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined) return fallback
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return fallback
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return `#${full.toUpperCase()}`
}

/**
 * Replaces the frozen Photo Frame page as a workspace. Padding, background,
 * caption, shadow and radius keep their ids and defaults; the live preview is
 * new, while Export writes the same PNG the frozen page did.
 */
export const meta = defineMeta({
  id: "screenshot-studio",
  kind: "workspace",
  icon: "camera",
  fields: {
    padding: F.number("Padding", DEFAULT_PADDING, { min: 0, max: 160, step: 1, unit: "px" }),
    background: F.color("Background", DEFAULT_BACKGROUND),
    caption: F.text("Caption", DEFAULT_CAPTION, { placeholder: "Optional caption" }),
    shadow: F.toggle("Drop shadow", true),
    radius: F.number("Corner radius", DEFAULT_RADIUS, {
      min: 0,
      max: 64,
      step: 1,
      unit: "px",
    }),
    frame: F.choice("Frame", DEFAULT_FRAME, FRAME_OPTIONS, {
      control: "select",
      hint: "Adds a window or device around the screenshot. No frame keeps the original layout.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "screenshot-studio",
      name: "Screenshot Studio",
      description: "Frame screenshots with paper, shadows, and captions.",
      category: "images",
      keywords: [
        "frame screenshot",
        "screenshot background",
        "add caption to screenshot",
        "screenshot studio",
        "photo frame",
      ],
      defaults: {
        padding: DEFAULT_PADDING,
        background: DEFAULT_BACKGROUND,
        caption: DEFAULT_CAPTION,
        shadow: true,
        radius: DEFAULT_RADIUS,
        frame: DEFAULT_FRAME,
      },
      copy: {
        example: "app.png → framed.png with 24px padding",
        howTo: [
          "Drop a screenshot or photo",
          "Choose the padding, paper color, corner radius, caption and optional frame",
          "Export, then download the framed PNG",
        ],
        faq: [
          {
            q: "Can I use my own background?",
            a: "Yes. Drop an image or pick a paper color.",
          },
          {
            q: "Which image types can I frame?",
            a: "PNG, JPEG, WebP, AVIF, GIF, and SVG screenshots all work; the export is always PNG.",
          },
        ],
      },
    },
    {
      slug: "browser-mockup",
      name: "Browser Mockup",
      description:
        "Place a screenshot in a browser window with traffic-light dots, an address pill and a soft shadow.",
      category: "images",
      keywords: ["browser mockup", "browser frame", "website mockup", "screenshot in browser"],
      defaults: {
        padding: 40,
        background: "#E8E2D6",
        caption: "",
        shadow: true,
        radius: 8,
        frame: "browser",
      },
      locked: { frame: "browser" },
      copy: {
        example: "landing.png → a browser-framed landing page",
        howTo: [
          "Drop a website screenshot",
          "Adjust the paper color, padding and corner radius",
          "Export the browser-framed PNG",
        ],
        faq: [
          {
            q: "Can I change the address text?",
            a: "The address pill is decorative and empty; the PNG keeps the visual weight of a browser bar without inventing a URL.",
          },
          {
            q: "Does the mockup change my screenshot?",
            a: "No. It is drawn at its original pixel size inside the frame and only the surrounding canvas is new.",
          },
        ],
      },
    },
    {
      slug: "laptop-mockup",
      name: "Laptop Mockup",
      description:
        "Show a screenshot on a laptop screen with a dark bezel, a camera dot and a base below the display.",
      category: "images",
      keywords: ["laptop mockup", "laptop frame", "screen mockup", "device mockup"],
      defaults: {
        padding: 48,
        background: "#E8E2D6",
        caption: "",
        shadow: true,
        radius: 6,
        frame: "laptop",
      },
      locked: { frame: "laptop" },
      copy: {
        example: "dashboard.png → a laptop-framed dashboard",
        howTo: [
          "Drop a screenshot or product shot",
          "Set the outer padding and paper color",
          "Export the laptop-framed PNG",
        ],
        faq: [
          {
            q: "Is the laptop drawn at an angle?",
            a: "No. The frame is a straight-on bezel and base, so the screenshot stays sharp and readable.",
          },
          {
            q: "Can I add a caption?",
            a: "Yes. The caption controls are still available and appear under the laptop frame when filled in.",
          },
        ],
      },
    },
    {
      slug: "macos-window-frame",
      name: "macOS Window Frame",
      description:
        "Wrap a screenshot in a macOS title bar with traffic-light controls and rounded window corners.",
      category: "images",
      keywords: ["macos window", "mac window frame", "window mockup", "screenshot window"],
      defaults: {
        padding: 32,
        background: "#ECE6DA",
        caption: "",
        shadow: true,
        radius: 10,
        frame: "macos",
      },
      locked: { frame: "macos" },
      copy: {
        example: "settings.png → a macOS-window-framed settings page",
        howTo: [
          "Drop an app or settings screenshot",
          "Choose the paper color, padding and corner radius",
          "Export the window-framed PNG",
        ],
        faq: [
          {
            q: "Are the traffic-light colors exact?",
            a: "They are the familiar red, amber and green circles, drawn at the size of the frame so they stay crisp in the PNG.",
          },
          {
            q: "Does it include a menu bar?",
            a: "No. The frame is just the window chrome, which keeps the focus on your screenshot.",
          },
        ],
      },
    },
    {
      slug: "phone-mockup",
      name: "Phone Mockup",
      description:
        "Put a screenshot inside a phone with a dark bezel, a notch and a home indicator for store shots.",
      category: "images",
      keywords: ["phone mockup", "phone frame", "mobile screenshot", "app store mockup"],
      defaults: {
        padding: 44,
        background: "#E8E2D6",
        caption: "",
        shadow: true,
        radius: 20,
        frame: "phone",
      },
      locked: { frame: "phone" },
      copy: {
        example: "home.png → a phone-framed app screen",
        howTo: [
          "Drop a mobile screenshot",
          "Adjust the padding, background and corner radius",
          "Export the phone-framed PNG",
        ],
        faq: [
          {
            q: "Which phone shape is used?",
            a: "A simple straight-on handset with a centered notch and home indicator, not a specific manufacturer's model.",
          },
          {
            q: "Can I use a tall screenshot?",
            a: "Yes. The frame takes the screenshot's aspect ratio and scales its chrome to fit, so tall pages keep their shape.",
          },
        ],
      },
    },
    {
      slug: "windows-window-frame",
      name: "Windows Window Frame",
      description:
        "Frame a screenshot in a Windows title bar with minimize, maximize and close controls.",
      category: "images",
      keywords: ["windows window", "windows frame", "window mockup", "screenshot window"],
      defaults: {
        padding: 32,
        background: "#ECE6DA",
        caption: "",
        shadow: true,
        radius: 6,
        frame: "windows",
      },
      locked: { frame: "windows" },
      copy: {
        example: "explorer.png → a Windows-window-framed screenshot",
        howTo: [
          "Drop a screenshot of an app or dialog",
          "Choose the paper color, padding and corner radius",
          "Export the window-framed PNG",
        ],
        faq: [
          {
            q: "Are the title-bar buttons interactive?",
            a: "No. They are drawn as part of the exported PNG; nothing in the image can be clicked.",
          },
          {
            q: "Can I remove the title bar?",
            a: "Yes. Export the original preset with the frame set to No frame, or drop the screenshot again in Screenshot Studio.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    padding: Math.round(clamp(numberOption(options["padding"], DEFAULT_PADDING), 0, 160)),
    background: hexOption(options["background"], DEFAULT_BACKGROUND),
    caption: options["caption"] ?? DEFAULT_CAPTION,
    shadow: booleanOption(options["shadow"], true),
    radius: Math.round(clamp(numberOption(options["radius"], DEFAULT_RADIUS), 0, 64)),
    frame: frameOption(options["frame"]),
  }),
})
