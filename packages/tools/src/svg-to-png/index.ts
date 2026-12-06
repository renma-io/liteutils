import { B, defineJob } from "@liteutils/toolkit"
import { clamp, formatHex, parseColor } from "../_shared/color.ts"
import { rasterizeSvg, svgDimensions, type SvgDimensions } from "../_shared/svg.ts"
import { meta } from "./meta.ts"

export interface TargetSize {
  readonly width: number
  readonly height: number
}

/** The frozen size rule: 0 width/height falls back to the intrinsic ratio. */
export const svgTargetSize = (
  intrinsic: SvgDimensions,
  requestedWidth: number,
  requestedHeight: number,
): TargetSize => {
  let width = requestedWidth
  let height = requestedHeight
  if (width <= 0 && height <= 0) {
    width = intrinsic.width
    height = intrinsic.height
  } else if (width <= 0) {
    width = (height * intrinsic.width) / intrinsic.height
  } else if (height <= 0) {
    height = (width * intrinsic.height) / intrinsic.width
  }
  return {
    width: Math.round(clamp(width, 1, 8192)),
    height: Math.round(clamp(height, 1, 8192)),
  }
}

/** `logo.svg` at 2× → `logo@2x.png`, otherwise `logo-512x512.png`. */
export const svgOutputName = (
  sourceName: string,
  size: TargetSize,
  intrinsic: SvgDimensions,
): string => {
  const sourceBase = sourceName.replace(/\.[^.]+$/u, "")
  const doubled =
    Math.abs(size.width - intrinsic.width * 2) < 1 &&
    Math.abs(size.height - intrinsic.height * 2) < 1
  return `${sourceBase}${doubled ? "@2x" : `-${size.width}x${size.height}`}.png`
}

/** Reads pasted SVG first, then a staged .svg, matching the legacy reader. */
export default defineJob(meta, {
  runsIn: "main",
  run: async (input, ctx) => {
    let svg = input.values.text.trim()
    let sourceName = "pasted.svg"
    const file = input.files[0]
    if (svg.length === 0 && file !== undefined) {
      svg = (await file.text()).trim()
      sourceName = file.name
    }
    if (!/<svg[\s>]/iu.test(svg)) {
      throw new Error("That does not look like SVG. Include a root <svg> element.")
    }
    const intrinsic = svgDimensions(svg)
    const size = svgTargetSize(intrinsic, input.values.width, input.values.height)
    const background = input.values.transparent
      ? undefined
      : formatHex(parseColor(input.values.background) ?? parseColor("#FFFFFF") ?? {
          r: 255,
          g: 255,
          b: 255,
          a: 1,
        })
    ctx.progress(35, `Rasterizing ${sourceName}`)
    const blob = await rasterizeSvg(svg, size.width, size.height, background)
    const name = svgOutputName(sourceName, size, intrinsic)
    ctx.progress(100, "Done")
    return {
      primaryText: [
        `Rasterized ${sourceName} → ${name}`,
        `${size.width} × ${size.height} px`,
        input.values.transparent
          ? "Background: transparent"
          : `Background: ${background ?? "#FFFFFF"}`,
        "PNG · runs on this device",
      ].join("\n"),
      blocks: [
        B.file(name, "image/png", new File([blob], name, { type: "image/png" })),
        B.stats([
          ["Source", sourceName],
          ["Intrinsic", `${Math.round(intrinsic.width)} × ${Math.round(intrinsic.height)} px`],
          ["Output", `${size.width} × ${size.height} px`],
          ["Background", input.values.transparent ? "transparent" : (background ?? "#FFFFFF")],
        ]),
      ],
    }
  },
})
