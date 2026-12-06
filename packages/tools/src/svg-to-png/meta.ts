import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="48" fill="#F4F0E8" />
  <circle cx="128" cy="128" r="82" fill="#F4A261" />
  <path d="M92 132l26 26 52-60" fill="none" stroke="#211D17" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
</svg>`

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

/**
 * Replaces the frozen SVG to PNG page. Width, height, background and
 * transparency keep their old ids, ranges and defaults. A pasted SVG wins over
 * a staged .svg file, exactly like the legacy source reader.
 */
export const meta = defineMeta({
  id: "svg-to-png",
  kind: "job",
  icon: "image",
  fields: {
    text: F.text("SVG", SAMPLE_SVG, {
      multiline: true,
      mono: true,
      acceptFiles: [".svg"],
      placeholder: "Paste SVG source, or drop an .svg file",
    }),
    width: F.number("Output width", 512, { min: 1, max: 8192, step: 1, unit: "px" }),
    height: F.number("Output height", 512, {
      min: 0,
      max: 8192,
      step: 1,
      unit: "px",
      hint: "Use 0 to keep the SVG aspect ratio.",
    }),
    background: F.color("Background", "#FFFFFF"),
    transparent: F.toggle("Transparent background", true),
  },
  accepts: {
    tokens: ["svg"],
    mimes: ["image/svg+xml", "text/plain", "text/xml"],
    extensions: [".svg"],
    multiple: false,
    min: 0,
    max: 1,
  },
  primaryAction: "Rasterize",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "svg-to-png",
      name: "SVG to PNG",
      description: "Rasterize an SVG to a PNG at an exact size, with optional transparency.",
      category: "design",
      alsoIn: ["images"],
      keywords: ["svg to png", "convert svg", "rasterize svg", "svg png", "export svg"],
      copy: {
        example: "logo.svg → logo@2x.png",
        howTo: [
          "Paste the SVG or drop an .svg file",
          "Set the output width and height; 0 height keeps the aspect ratio",
          "Choose transparency or a background colour, then rasterize",
        ],
        faq: [
          {
            q: "Does it keep transparency?",
            a: "Yes. Transparency is on by default; turn it off to fill the background with a colour.",
          },
          {
            q: "Why is my PNG blurry?",
            a: "SVG text and effects are rasterized at the size you ask for. Increase the output size for a sharper result.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const width = Number.parseFloat(options["width"] ?? "512")
    const height = Number.parseFloat(options["height"] ?? "512")
    return {
      width: Number.isFinite(width) ? Math.min(8192, Math.max(1, width)) : 512,
      height: Number.isFinite(height) ? Math.min(8192, Math.max(0, height)) : 512,
      background: options["background"] ?? "#FFFFFF",
      transparent: booleanOption(options["transparent"], true),
    }
  },
})
