import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const SAMPLE_VIEWPORTS = [320, 390, 480, 768, 1024, 1280, 1440, 1920] as const

const trim = (value: number, digits = 3): string => {
  if (!Number.isFinite(value)) return "0"
  const rounded = Number(value.toFixed(digits))
  return Object.is(rounded, -0) ? "0" : String(rounded)
}

const invalid = (title: string, body: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, body)],
})

interface FluidScale {
  readonly minSize: number
  readonly maxSize: number
  readonly minViewport: number
  readonly maxViewport: number
  readonly rootSize: number
  readonly outputUnit: "rem" | "px"
}

const preferredAt = (scale: FluidScale, viewport: number): number => {
  const slope = (scale.maxSize - scale.minSize) / (scale.maxViewport - scale.minViewport)
  return scale.minSize + slope * (viewport - scale.minViewport)
}

const clampedAt = (scale: FluidScale, viewport: number): number =>
  Math.min(scale.maxSize, Math.max(scale.minSize, preferredAt(scale, viewport)))

const sizeIn = (value: number, unit: "rem" | "px", rootSize: number): string =>
  unit === "rem" ? `${trim(value / rootSize)}rem` : `${trim(value)}px`

export default defineCompute(meta, {
  compute: (values) => {
    if (values.minViewport >= values.maxViewport) {
      return invalid(
        "The viewport range runs backwards.",
        "The starting width must be smaller than the ending width. Try 320 px and 1440 px.",
      )
    }
    if (values.minSize > values.maxSize) {
      return invalid(
        "The minimum size is larger than the maximum.",
        "Swap the two sizes: the text should start small and grow, or stay the same.",
      )
    }
    if (!Number.isFinite(values.rootSize) || values.rootSize <= 0) {
      return invalid("The root font size must be above zero.", "Use 16 px for the browser default.")
    }

    const scale: FluidScale = {
      minSize: values.minSize,
      maxSize: values.maxSize,
      minViewport: values.minViewport,
      maxViewport: values.maxViewport,
      rootSize: values.rootSize,
      outputUnit: values.outputUnit,
    }
    const span = values.maxViewport - values.minViewport
    const slope = (values.maxSize - values.minSize) / span
    const intercept = values.minSize - slope * values.minViewport
    const unit = values.outputUnit

    const minText = sizeIn(values.minSize, unit, values.rootSize)
    const maxText = sizeIn(values.maxSize, unit, values.rootSize)
    const slopeText = `${trim(slope * 100)}vw`
    const sign = intercept < 0 ? "-" : "+"
    const absoluteIntercept = sizeIn(Math.abs(intercept), unit, values.rootSize)
    const preferred = `${absoluteIntercept} ${sign} ${slopeText}`
    const fluid = `clamp(${minText}, calc(${preferred}), ${maxText})`
    const declaration = `font-size: ${fluid};`

    const rows = SAMPLE_VIEWPORTS.map((viewport) => [
      `${viewport} px`,
      sizeIn(clampedAt(scale, viewport), unit, values.rootSize),
      sizeIn(preferredAt(scale, viewport), unit, values.rootSize),
    ])
    const growth = values.maxSize - values.minSize

    return {
      primaryText: declaration,
      blocks: [
        B.code("css", declaration, { fileName: "fluid-font-size.css" }),
        B.stats([
          ["Range", `${minText} → ${maxText}`],
          ["Viewport", `${values.minViewport} px → ${values.maxViewport} px`],
          ["Slope", `${trim(slope * 100)}vw`],
          ["Growth", sizeIn(growth, unit, values.rootSize)],
          ["Root", `${values.rootSize} px`],
          ["At 768 px", sizeIn(clampedAt(scale, 768), unit, values.rootSize)],
        ]),
        B.table(
          [
            "Viewport",
            { label: "Clamped size", align: "end" },
            { label: "Linear value", align: "end" },
          ],
          rows,
          { title: "Size at common widths", csvName: "fluid-font-sizes.csv" },
        ),
        B.notice(
          "info",
          "The middle term is a straight line.",
          `The browser grows the text by ${trim(slope * 100)} px for every 100 px of viewport between ${values.minViewport} px and ${values.maxViewport} px, then holds the ${maxText} maximum. Keep the line length in check with a max-width; a larger font does not widen the measure by itself.`,
        ),
      ],
    }
  },
})
