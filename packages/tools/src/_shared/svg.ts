/**
 * SVG bytes, dimensions and rasterisation shared by the design jobs.
 *
 * The minifier and intrinsic-size reader are copies of the frozen
 * `studio.ts` helpers, so the optimizer output and the SVG-to-PNG size
 * fallbacks stay byte-compatible with the legacy pages. Nothing here touches
 * the DOM until a main-thread rasterisation call is made.
 */

export interface SvgDimensions {
  readonly width: number
  readonly height: number
}

const lengthAttribute = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined
  const match = /^\s*([\d.]+)\s*(px|pt|pc|cm|mm|in)?\s*$/iu.exec(value)
  if (match === null || match[1] === undefined) return undefined
  const amount = Number.parseFloat(match[1])
  if (!Number.isFinite(amount) || amount <= 0) return undefined
  const unit = (match[2] ?? "px").toLowerCase()
  const factor =
    unit === "pt"
      ? 96 / 72
      : unit === "pc"
        ? 16
        : unit === "cm"
          ? 96 / 2.54
          : unit === "mm"
            ? 96 / 25.4
            : unit === "in"
              ? 96
              : 1
  return amount * factor
}

/** Width and height from `width`/`height`, else the viewBox, else 300 × 150. */
export const svgDimensions = (svg: string): SvgDimensions => {
  const widthMatch = /\bwidth\s*=\s*["']([^"']+)["']/iu.exec(svg)
  const heightMatch = /\bheight\s*=\s*["']([^"']+)["']/iu.exec(svg)
  const viewBoxMatch = /\bviewBox\s*=\s*["']([^"']+)["']/iu.exec(svg)
  const viewBox = viewBoxMatch?.[1]
    ?.trim()
    .split(/[\s,]+/u)
    .map((part) => Number.parseFloat(part))
  const viewWidth =
    viewBox !== undefined && viewBox.length === 4 && viewBox[2] !== undefined
      ? viewBox[2]
      : undefined
  const viewHeight =
    viewBox !== undefined && viewBox.length === 4 && viewBox[3] !== undefined
      ? viewBox[3]
      : undefined
  const width =
    lengthAttribute(widthMatch?.[1]) ??
    (viewWidth !== undefined && viewWidth > 0 ? viewWidth : undefined)
  const height =
    lengthAttribute(heightMatch?.[1]) ??
    (viewHeight !== undefined && viewHeight > 0 ? viewHeight : undefined)
  const fallbackWidth = width ?? 300
  const fallbackHeight = height ?? 150
  if (width !== undefined && height === undefined) {
    return {
      width: fallbackWidth,
      height: (fallbackWidth * (viewHeight ?? fallbackHeight)) / (viewWidth ?? fallbackWidth),
    }
  }
  if (height !== undefined && width === undefined) {
    return {
      width: (fallbackHeight * (viewWidth ?? fallbackWidth)) / (viewHeight ?? fallbackHeight),
      height: fallbackHeight,
    }
  }
  return { width: fallbackWidth, height: fallbackHeight }
}

const collapseTag = (value: string): string => {
  let output = ""
  let quote: string | null = null
  let pendingSpace = false
  for (const character of value) {
    if (quote !== null) {
      output += character
      if (character === quote) quote = null
      continue
    }
    if (character === '"' || character === "'") {
      if (pendingSpace && output.length > 0 && !output.endsWith(" ")) output += " "
      pendingSpace = false
      quote = character
      output += character
      continue
    }
    if (/\s/u.test(character)) {
      pendingSpace = true
      continue
    }
    if (pendingSpace && output.length > 0) output += " "
    pendingSpace = false
    output += character
  }
  return output
}

const removeElement = (source: string, name: string): string =>
  source
    .replace(new RegExp(`<${name}\\b[^>]*\\/>`, "giu"), "")
    .replace(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?<\\/${name}>`, "giu"), "")

/** The frozen SVG Tidy pass: compact tags, whitespace and editor metadata. */
export const minifySvg = (source: string, stripMetadata: boolean): string => {
  let svg = source.replace(/^\uFEFF/u, "")
  svg = svg.replace(/<\?xml[\s\S]*?\?>/giu, "")
  svg = svg.replace(/<!DOCTYPE[\s\S]*?>/giu, "")
  svg = svg.replace(/<!--[\s\S]*?-->/gu, "")
  if (stripMetadata) {
    svg = removeElement(svg, "metadata")
    svg = removeElement(svg, "sodipodi:namedview")
    svg = svg.replace(/<(?:inkscape|sodipodi):[\w.-]+\b[^>]*\/>/giu, "")
    svg = svg.replace(
      /<(?:inkscape|sodipodi):[\w.-]+\b[^>]*>[\s\S]*?<\/(?:inkscape|sodipodi):[\w.-]+>/giu,
      "",
    )
    svg = svg.replace(/\s(?:inkscape|sodipodi):[\w.-]+=(?:"[^"]*"|'[^']*')/giu, "")
  }
  svg = svg.replace(/<([^<>]*)>/gu, (_match, inner: string) =>
    inner.startsWith("!") || inner.startsWith("?") ? `<${inner}>` : `<${collapseTag(inner)}>`,
  )
  svg = svg.replace(/>\s+</gu, "><")
  svg = svg.replace(/\s+\/>/gu, "/>")
  svg = svg.replace(/\s+>/gu, ">")
  svg = svg.replace(/></gu, "><")
  return svg.trim()
}

export const ensureSvgNamespace = (svg: string): string => {
  if (/<svg\b[^>]*\bxmlns\s*=/iu.test(svg)) return svg
  return svg.replace(/<svg\b/iu, '<svg xmlns="http://www.w3.org/2000/svg"')
}

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== "function") {
      reject(new Error("This browser cannot encode the canvas as PNG."))
      return
    }
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("The canvas could not be encoded as PNG."))
        return
      }
      resolve(blob)
    }, "image/png")
  })

/** Main thread only: draw one SVG into a canvas and return PNG bytes. */
export const rasterizeSvg = async (
  svg: string,
  width: number,
  height: number,
  background: string | undefined,
): Promise<Blob> => {
  const image = new Image()
  const url = URL.createObjectURL(new Blob([ensureSvgNamespace(svg)], { type: "image/svg+xml" }))
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () =>
        reject(new Error("The SVG could not be loaded. Check that it is valid SVG."))
      image.src = url
    })
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (context === null) {
      throw new Error("The canvas could not be created in this browser.")
    }
    if (background !== undefined) {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(image, 0, 0, width, height)
    return await canvasToBlob(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}
