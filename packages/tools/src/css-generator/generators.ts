import { colorOf, mixColors } from "../_shared/color.ts"
import {
  borderValue,
  boxShadowValue,
  clampNumber,
  cssColor,
  cssColorValue,
  decimalNumber,
  safeClassName,
  seededRandom,
  withAlpha,
  wholeNumber,
} from "./css.ts"
import type { CssValues } from "./meta.ts"

export type CssGenerator = CssValues["generator"]

export interface CssArtifact {
  readonly css: string
  readonly fileName: string
  /** Swatches shown under the answer, as CSS color values. */
  readonly colors: ReadonlyArray<{ readonly value: string; readonly label: string }>
  readonly stats: ReadonlyArray<readonly [label: string, value: string]>
}

const BLOB_FALLBACK = "#7C3AED"
const BUTTON_FALLBACK = "#F4A261"
const INK_FALLBACK = "#111111"
const NOISE_FALLBACK = "#F4F0E8"
const GLASS_FALLBACK = "#FFFFFF"
const NEUMORPHISM_FALLBACK = "#E0E5EC"

const uniqueSwatches = (
  colors: ReadonlyArray<{ readonly value: string; readonly label: string }>,
): ReadonlyArray<{ readonly value: string; readonly label: string }> => {
  const seen = new Set<string>()
  return colors.filter((color) => {
    if (seen.has(color.value)) return false
    seen.add(color.value)
    return true
  })
}

const blobCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const size = wholeNumber(values.size, 48, 640, 240)
  const seed = wholeNumber(values.blobSeed, 1, 9999, 7)
  const variation = wholeNumber(values.blobVariation, 0, 50, 35)
  const random = seededRandom(seed)
  const radii = Array.from({ length: 8 }, () =>
    wholeNumber(50 + (random() * 2 - 1) * variation, 0, 100, 50),
  )
  const horizontal = radii
    .slice(0, 4)
    .map((radius) => `${radius}%`)
    .join(" ")
  const vertical = radii
    .slice(4)
    .map((radius) => `${radius}%`)
    .join(" ")
  const base = cssColor(values.baseColor, BLOB_FALLBACK)
  const baseValue = cssColorValue(base)

  const css = [
    `.${className} {`,
    `  width: ${size}px;`,
    `  height: ${size}px;`,
    `  background: ${baseValue};`,
    `  border-radius: ${horizontal} / ${vertical};`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "blob.css",
    colors: uniqueSwatches([{ value: baseValue, label: "Blob fill" }]),
    stats: [
      ["Seed", String(seed)],
      ["Variation", `${variation}%`],
      ["Size", `${size}px`],
    ],
  }
}

const buttonCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const base = cssColor(values.baseColor, BUTTON_FALLBACK)
  const ink = cssColor(values.inkColor, INK_FALLBACK)
  const baseValue = cssColorValue(base)
  const inkValue = cssColorValue(ink)
  const radius = wholeNumber(values.radius, 0, 120, 12)
  const paddingX = wholeNumber(values.paddingX, 0, 96, 24)
  const paddingY = wholeNumber(values.paddingY, 0, 96, 12)
  const borderWidth = wholeNumber(values.borderWidth, 0, 12, 2)
  const shadowX = wholeNumber(values.shadowX, -48, 48, 0)
  const shadowY = wholeNumber(values.shadowY, -48, 48, 6)
  const shadowBlur = wholeNumber(values.shadowBlur, 0, 80, 0)
  const hoverY = wholeNumber(shadowY + 2, -48, 48, shadowY)
  const activeY = wholeNumber(shadowY - 4, -48, 48, shadowY)

  const css = [
    `.${className} {`,
    "  display: inline-flex;",
    "  align-items: center;",
    "  justify-content: center;",
    `  padding: ${paddingY}px ${paddingX}px;`,
    `  border: ${borderValue(borderWidth, ink)};`,
    `  border-radius: ${radius}px;`,
    `  background: ${baseValue};`,
    `  color: ${inkValue};`,
    "  font: inherit;",
    "  font-weight: 600;",
    "  line-height: 1.2;",
    `  box-shadow: ${boxShadowValue(shadowX, shadowY, shadowBlur, ink)};`,
    "  cursor: pointer;",
    "  transition: transform 120ms ease, box-shadow 120ms ease;",
    "}",
    `.${className}:hover {`,
    "  transform: translateY(-2px);",
    `  box-shadow: ${boxShadowValue(shadowX, hoverY, shadowBlur, ink)};`,
    "}",
    `.${className}:active {`,
    "  transform: translateY(2px);",
    `  box-shadow: ${boxShadowValue(shadowX, activeY, shadowBlur, ink)};`,
    "}",
    `.${className}:focus-visible {`,
    `  outline: 3px solid ${inkValue};`,
    "  outline-offset: 3px;",
    "}",
  ].join("\n")

  return {
    css,
    fileName: "button.css",
    colors: uniqueSwatches([
      { value: baseValue, label: "Button" },
      { value: inkValue, label: "Ink" },
    ]),
    stats: [
      ["Radius", `${radius}px`],
      ["Padding", `${paddingY}px ${paddingX}px`],
      ["Shadow", `${shadowX}px ${shadowY}px ${shadowBlur}px`],
    ],
  }
}

const noiseSvg = (
  size: number,
  frequency: number,
  octaves: number,
  seed: number,
  opacity: number,
): string =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    '<filter id="noise" x="0" y="0" width="100%" height="100%">',
    `<feTurbulence type="fractalNoise" baseFrequency="${frequency.toFixed(2)}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>`,
    '<feColorMatrix type="saturate" values="0"/>',
    "</filter>",
    `<rect width="${size}" height="${size}" filter="url(#noise)" opacity="${opacity.toFixed(2)}"/>`,
    "</svg>",
  ].join("")

const noiseDataUri = (svg: string): string =>
  `data:image/svg+xml,${encodeURIComponent(svg)
    .replaceAll("'", "%27")
    .replaceAll("(", "%28")
    .replaceAll(")", "%29")}`

const noiseCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const size = wholeNumber(values.size, 48, 640, 240)
  const frequency = decimalNumber(values.noiseFrequency, 0.05, 2, 0.8)
  const octaves = wholeNumber(values.noiseOctaves, 1, 5, 3)
  const seed = wholeNumber(values.noiseSeed, 0, 9999, 4)
  const opacity = wholeNumber(values.opacity, 0, 100, 18)
  const base = cssColor(values.baseColor, NOISE_FALLBACK)
  const baseValue = cssColorValue(base)
  const uri = noiseDataUri(noiseSvg(size, frequency, octaves, seed, opacity / 100))

  const css = [
    `.${className} {`,
    `  width: ${size}px;`,
    `  height: ${size}px;`,
    `  background-color: ${baseValue};`,
    `  background-image: url("${uri}");`,
    "  background-repeat: repeat;",
    `  background-size: ${size}px ${size}px;`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "noise.css",
    colors: uniqueSwatches([{ value: baseValue, label: "Backing color" }]),
    stats: [
      ["Tile", `${size}px`],
      ["Frequency", frequency.toFixed(2)],
      ["Octaves", String(octaves)],
      ["Seed", String(seed)],
      ["Opacity", `${opacity}%`],
    ],
  }
}

const glassCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const base = cssColor(values.baseColor, GLASS_FALLBACK)
  const ink = cssColor(values.inkColor, INK_FALLBACK)
  const radius = wholeNumber(values.radius, 0, 120, 24)
  const size = wholeNumber(values.size, 48, 640, 320)
  const paddingX = wholeNumber(values.paddingX, 0, 96, 28)
  const paddingY = wholeNumber(values.paddingY, 0, 96, 24)
  const borderWidth = wholeNumber(values.borderWidth, 0, 12, 1)
  const shadowX = wholeNumber(values.shadowX, -48, 48, 0)
  const shadowY = wholeNumber(values.shadowY, -48, 48, 18)
  const shadowBlur = wholeNumber(values.shadowBlur, 0, 80, 40)
  const tint = wholeNumber(values.opacity, 0, 100, 18) / 100
  const backdrop = wholeNumber(values.blur, 0, 64, 16)
  const background = withAlpha(base, base.a * tint)
  const borderColor = withAlpha(base, Math.min(1, base.a * tint + 0.25))
  const shadowColor = withAlpha(ink, ink.a * 0.18)

  const css = [
    `.${className} {`,
    `  width: ${size}px;`,
    "  max-width: 100%;",
    `  padding: ${paddingY}px ${paddingX}px;`,
    `  border: ${borderValue(borderWidth, borderColor)};`,
    `  border-radius: ${radius}px;`,
    `  background: ${cssColorValue(background)};`,
    `  color: ${cssColorValue(ink)};`,
    `  box-shadow: ${boxShadowValue(shadowX, shadowY, shadowBlur, shadowColor)};`,
    `  backdrop-filter: blur(${backdrop}px);`,
    `  -webkit-backdrop-filter: blur(${backdrop}px);`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "glassmorphism.css",
    colors: uniqueSwatches([
      { value: cssColorValue(background), label: "Glass tint" },
      { value: cssColorValue(borderColor), label: "Glass border" },
      { value: cssColorValue(ink), label: "Ink" },
    ]),
    stats: [
      ["Tint", `${Math.round(tint * 100)}%`],
      ["Backdrop blur", `${backdrop}px`],
      ["Shadow", `${shadowX}px ${shadowY}px ${shadowBlur}px`],
    ],
  }
}

const neoCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const base = cssColor(values.baseColor, "#FFDE59")
  const ink = cssColor(values.inkColor, INK_FALLBACK)
  const radius = wholeNumber(values.radius, 0, 120, 0)
  const size = wholeNumber(values.size, 48, 640, 320)
  const paddingX = wholeNumber(values.paddingX, 0, 96, 28)
  const paddingY = wholeNumber(values.paddingY, 0, 96, 24)
  const borderWidth = wholeNumber(values.borderWidth, 0, 12, 3)
  const shadowX = wholeNumber(values.shadowX, -48, 48, 8)
  const shadowY = wholeNumber(values.shadowY, -48, 48, 8)
  const shadowBlur = wholeNumber(values.shadowBlur, 0, 80, 0)
  const hoverX = wholeNumber(shadowX + 2, -48, 48, shadowX)
  const hoverY = wholeNumber(shadowY + 2, -48, 48, shadowY)

  const css = [
    `.${className} {`,
    `  width: ${size}px;`,
    "  max-width: 100%;",
    `  padding: ${paddingY}px ${paddingX}px;`,
    `  border: ${borderValue(borderWidth, ink)};`,
    `  border-radius: ${radius}px;`,
    `  background: ${cssColorValue(base)};`,
    `  color: ${cssColorValue(ink)};`,
    `  box-shadow: ${boxShadowValue(shadowX, shadowY, shadowBlur, ink)};`,
    "  transition: transform 120ms ease, box-shadow 120ms ease;",
    "}",
    `.${className}:hover {`,
    "  transform: translate(-2px, -2px);",
    `  box-shadow: ${boxShadowValue(hoverX, hoverY, shadowBlur, ink)};`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "neo-brutalism.css",
    colors: uniqueSwatches([
      { value: cssColorValue(base), label: "Card" },
      { value: cssColorValue(ink), label: "Ink" },
    ]),
    stats: [
      ["Border", `${borderWidth}px`],
      ["Shadow", `${shadowX}px ${shadowY}px ${shadowBlur}px`],
      ["Radius", `${radius}px`],
    ],
  }
}

const neumorphismCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const base = cssColor(values.baseColor, NEUMORPHISM_FALLBACK)
  const ink = cssColor(values.inkColor, INK_FALLBACK)
  const radius = wholeNumber(values.radius, 0, 120, 24)
  const size = wholeNumber(values.size, 48, 640, 320)
  const paddingX = wholeNumber(values.paddingX, 0, 96, 28)
  const paddingY = wholeNumber(values.paddingY, 0, 96, 24)
  const shadowX = wholeNumber(values.shadowX, -48, 48, 8)
  const shadowY = wholeNumber(values.shadowY, -48, 48, 8)
  const shadowBlur = wholeNumber(values.shadowBlur, 0, 80, 20)
  const light = mixColors(base, colorOf(255, 255, 255), 0.65)
  const dark = mixColors(base, colorOf(0, 0, 0), 0.2)
  const lightValue = cssColorValue(light)
  const darkValue = cssColorValue(dark)

  const css = [
    `.${className} {`,
    `  width: ${size}px;`,
    "  max-width: 100%;",
    `  padding: ${paddingY}px ${paddingX}px;`,
    `  border-radius: ${radius}px;`,
    `  background: ${cssColorValue(base)};`,
    `  color: ${cssColorValue(ink)};`,
    `  box-shadow: ${boxShadowValue(-shadowX, -shadowY, shadowBlur, light)}, ${boxShadowValue(shadowX, shadowY, shadowBlur, dark)};`,
    "  transition: box-shadow 120ms ease;",
    "}",
    `.${className}:active {`,
    `  box-shadow: inset ${boxShadowValue(-shadowX, -shadowY, shadowBlur, light)}, inset ${boxShadowValue(shadowX, shadowY, shadowBlur, dark)};`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "neumorphism.css",
    colors: uniqueSwatches([
      { value: cssColorValue(base), label: "Surface" },
      { value: lightValue, label: "Light shadow" },
      { value: darkValue, label: "Dark shadow" },
    ]),
    stats: [
      ["Offset", `${shadowX}px ${shadowY}px`],
      ["Blur", `${shadowBlur}px`],
      ["Light", lightValue],
      ["Dark", darkValue],
    ],
  }
}

const textShadowCss = (values: CssValues): CssArtifact => {
  const className = safeClassName(values.className)
  const base = cssColor(values.baseColor, "#1F2937")
  const ink = cssColor(values.inkColor, BUTTON_FALLBACK)
  const shadowX = wholeNumber(values.shadowX, -48, 48, 2)
  const shadowY = wholeNumber(values.shadowY, -48, 48, 2)
  const shadowBlur = wholeNumber(values.shadowBlur, 0, 80, 0)
  const layers = wholeNumber(values.layers, 1, 8, 4)
  const shadows = Array.from({ length: layers }, (_, index) => {
    const step = index + 1
    const fade = layers === 1 ? 1 : 1 - (0.6 * index) / (layers - 1)
    const color = withAlpha(ink, ink.a * clampNumber(fade, 0.4, 1))
    return boxShadowValue(shadowX * step, shadowY * step, shadowBlur, color)
  })

  const css = [
    `.${className} {`,
    "  display: inline-block;",
    `  color: ${cssColorValue(base)};`,
    "  font-size: clamp(2rem, 6vw, 4rem);",
    "  font-weight: 700;",
    "  line-height: 1.1;",
    "  letter-spacing: 0.02em;",
    `  text-shadow: ${shadows.join(", ")};`,
    "}",
  ].join("\n")

  return {
    css,
    fileName: "text-shadow.css",
    colors: uniqueSwatches([
      { value: cssColorValue(base), label: "Text" },
      { value: cssColorValue(ink), label: "Shadow" },
    ]),
    stats: [
      ["Layers", String(layers)],
      ["Step", `${shadowX}px ${shadowY}px`],
      ["Blur", `${shadowBlur}px`],
    ],
  }
}

export const generateCss = (values: CssValues): CssArtifact => {
  switch (values.generator) {
    case "blob":
      return blobCss(values)
    case "button":
      return buttonCss(values)
    case "noise":
      return noiseCss(values)
    case "glassmorphism":
      return glassCss(values)
    case "neo-brutalism":
      return neoCss(values)
    case "neumorphism":
      return neumorphismCss(values)
    case "text-shadow":
      return textShadowCss(values)
    default: {
      const unreachable: never = values.generator
      throw new Error(`Unknown CSS generator: ${String(unreachable)}`)
    }
  }
}

/** Exposed for focused tests of the deterministic SVG-to-data-URI path. */
export const noiseDataUriForTest = (
  size: number,
  frequency: number,
  octaves: number,
  seed: number,
  opacity: number,
): string => noiseDataUri(noiseSvg(size, frequency, octaves, seed, opacity))
