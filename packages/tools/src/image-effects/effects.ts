import type { ValuesOf } from "@liteutils/toolkit"
import type { meta } from "./meta.ts"
import { parseHexColor, withSuffix, type ImageRgb } from "../_shared/image.ts"

export type ImageEffectValues = ValuesOf<typeof meta.fields>

export type EffectName = ImageEffectValues["effect"]

const EFFECT_LABELS = {
  blur: "Blur",
  colorize: "Colorize",
  duotone: "Duotone",
  edges: "Edge detection",
  emboss: "Emboss",
  grain: "Film grain",
  gamma: "Gamma correction",
  grayscale: "Grayscale",
  halftone: "Halftone",
  "hue-saturation": "Hue shift",
  invert: "Invert colours",
  sketch: "Pencil sketch",
  pixelate: "Pixelate",
  posterize: "Posterize",
  sepia: "Sepia",
  sharpen: "Sharpen",
  solarize: "Solarize",
  threshold: "Black and white",
  vignette: "Vignette",
} satisfies Record<EffectName, string>

const EFFECT_SUFFIXES = {
  blur: "blur",
  colorize: "colorize",
  duotone: "duotone",
  edges: "edges",
  emboss: "emboss",
  grain: "grain",
  gamma: "gamma",
  grayscale: "grayscale",
  halftone: "halftone",
  "hue-saturation": "hue",
  invert: "invert",
  sketch: "sketch",
  pixelate: "pixelate",
  posterize: "posterize",
  sepia: "sepia",
  sharpen: "sharpen",
  solarize: "solarize",
  threshold: "threshold",
  vignette: "vignette",
} satisfies Record<EffectName, string>

export const effectLabel = (effect: EffectName): string => EFFECT_LABELS[effect]

export const effectOutputName = (fileName: string, effect: EffectName): string =>
  withSuffix(fileName, `-${EFFECT_SUFFIXES[effect]}`, "png")

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const clampByte = (value: number): number => Math.round(clamp(value, 0, 255))

const luma = (red: number, green: number, blue: number): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue

const pixelOffset = (x: number, y: number, width: number): number => (y * width + x) * 4

const offsetAt = (x: number, y: number, width: number, height: number): number =>
  pixelOffset(clamp(x, 0, width - 1), clamp(y, 0, height - 1), width)

const isFrame = (data: Uint8ClampedArray, width: number, height: number): boolean =>
  width > 0 && height > 0 && data.length >= width * height * 4

/**
 * Fixed seed for Film Grain. The hash is positional, so grain does not depend
 * on how many times the tool has been run and two exports at the same settings
 * are byte-for-byte identical.
 */
export const FILM_GRAIN_SEED = 0x9e3779b9

const grainNoise = (x: number, y: number): number => {
  let hash = Math.imul(x + 1, 374_761_393) ^ Math.imul(y + 1, 668_265_263) ^ FILM_GRAIN_SEED
  hash = Math.imul(hash ^ (hash >>> 13), 1_274_126_177)
  hash ^= hash >>> 16
  return (hash >>> 0) / 4_294_967_295
}

/**
 * Separable box blur with clamped edges. The radius is capped at 50 px, which
 * keeps the sliding-window sums within a sane range on full-size photos.
 */
export const boxBlur = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): void => {
  if (!isFrame(data, width, height)) return
  const r = clamp(Math.round(radius), 0, 50)
  if (r === 0) return
  const count = r * 2 + 1
  const source = new Uint8ClampedArray(data)
  const horizontal = new Uint8ClampedArray(data.length)

  for (let y = 0; y < height; y += 1) {
    let red = 0
    let green = 0
    let blue = 0
    let alpha = 0
    for (let dx = -r; dx <= r; dx += 1) {
      const offset = offsetAt(clamp(dx, 0, width - 1), y, width, height)
      red += source[offset] ?? 0
      green += source[offset + 1] ?? 0
      blue += source[offset + 2] ?? 0
      alpha += source[offset + 3] ?? 0
    }
    for (let x = 0; x < width; x += 1) {
      const offset = pixelOffset(x, y, width)
      horizontal[offset] = Math.round(red / count)
      horizontal[offset + 1] = Math.round(green / count)
      horizontal[offset + 2] = Math.round(blue / count)
      horizontal[offset + 3] = Math.round(alpha / count)
      if (x === width - 1) continue
      const remove = offsetAt(clamp(x - r, 0, width - 1), y, width, height)
      const add = offsetAt(clamp(x + r + 1, 0, width - 1), y, width, height)
      red += (source[add] ?? 0) - (source[remove] ?? 0)
      green += (source[add + 1] ?? 0) - (source[remove + 1] ?? 0)
      blue += (source[add + 2] ?? 0) - (source[remove + 2] ?? 0)
      alpha += (source[add + 3] ?? 0) - (source[remove + 3] ?? 0)
    }
  }

  for (let x = 0; x < width; x += 1) {
    let red = 0
    let green = 0
    let blue = 0
    let alpha = 0
    for (let dy = -r; dy <= r; dy += 1) {
      const offset = offsetAt(x, clamp(dy, 0, height - 1), width, height)
      red += horizontal[offset] ?? 0
      green += horizontal[offset + 1] ?? 0
      blue += horizontal[offset + 2] ?? 0
      alpha += horizontal[offset + 3] ?? 0
    }
    for (let y = 0; y < height; y += 1) {
      const offset = pixelOffset(x, y, width)
      data[offset] = Math.round(red / count)
      data[offset + 1] = Math.round(green / count)
      data[offset + 2] = Math.round(blue / count)
      data[offset + 3] = Math.round(alpha / count)
      if (y === height - 1) continue
      const remove = offsetAt(x, clamp(y - r, 0, height - 1), width, height)
      const add = offsetAt(x, clamp(y + r + 1, 0, height - 1), width, height)
      red += (horizontal[add] ?? 0) - (horizontal[remove] ?? 0)
      green += (horizontal[add + 1] ?? 0) - (horizontal[remove + 1] ?? 0)
      blue += (horizontal[add + 2] ?? 0) - (horizontal[remove + 2] ?? 0)
      alpha += (horizontal[add + 3] ?? 0) - (horizontal[remove + 3] ?? 0)
    }
  }
}

const colorize = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const tint = parseHexColor(values.tint) ?? { r: 224, g: 122, b: 95 }
  const mix = clamp(values.amount, 0, 100) / 100
  for (let offset = 0; offset < data.length; offset += 4) {
    const red = data[offset] ?? 0
    const green = data[offset + 1] ?? 0
    const blue = data[offset + 2] ?? 0
    const tone = luma(red, green, blue) / 255
    data[offset] = clampByte(red * (1 - mix) + tint.r * tone * mix)
    data[offset + 1] = clampByte(green * (1 - mix) + tint.g * tone * mix)
    data[offset + 2] = clampByte(blue * (1 - mix) + tint.b * tone * mix)
  }
}

const duotone = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const dark = parseHexColor(values.darkColor) ?? { r: 29, g: 43, b: 83 }
  const light = parseHexColor(values.lightColor) ?? { r: 242, g: 193, b: 78 }
  for (let offset = 0; offset < data.length; offset += 4) {
    const tone = luma(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0) / 255
    data[offset] = clampByte(dark.r * (1 - tone) + light.r * tone)
    data[offset + 1] = clampByte(dark.g * (1 - tone) + light.g * tone)
    data[offset + 2] = clampByte(dark.b * (1 - tone) + light.b * tone)
  }
}

const edgeDetection = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const source = new Uint8ClampedArray(data)
  const strength = (clamp(values.amount, 0, 100) / 100) * 1.5
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const topLeft = offsetAt(x - 1, y - 1, width, height)
      const top = offsetAt(x, y - 1, width, height)
      const topRight = offsetAt(x + 1, y - 1, width, height)
      const left = offsetAt(x - 1, y, width, height)
      const right = offsetAt(x + 1, y, width, height)
      const bottomLeft = offsetAt(x - 1, y + 1, width, height)
      const bottom = offsetAt(x, y + 1, width, height)
      const bottomRight = offsetAt(x + 1, y + 1, width, height)
      const at = (offset: number): number =>
        luma(source[offset] ?? 0, source[offset + 1] ?? 0, source[offset + 2] ?? 0)
      const gx =
        -at(topLeft) +
        at(topRight) -
        2 * at(left) +
        2 * at(right) -
        at(bottomLeft) +
        at(bottomRight)
      const gy =
        -at(topLeft) -
        2 * at(top) -
        at(topRight) +
        at(bottomLeft) +
        2 * at(bottom) +
        at(bottomRight)
      const edge = clampByte(255 - Math.sqrt(gx * gx + gy * gy) * strength)
      const offset = pixelOffset(x, y, width)
      data[offset] = edge
      data[offset + 1] = edge
      data[offset + 2] = edge
    }
  }
}

const emboss = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const source = new Uint8ClampedArray(data)
  const strength = (clamp(values.amount, 0, 100) / 100) * 0.6
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (px: number, py: number): number => {
        const offset = offsetAt(px, py, width, height)
        return luma(source[offset] ?? 0, source[offset + 1] ?? 0, source[offset + 2] ?? 0)
      }
      const sum =
        -2 * at(x - 1, y - 1) -
        at(x, y - 1) -
        at(x - 1, y) +
        at(x + 1, y) +
        at(x, y + 1) +
        2 * at(x + 1, y + 1)
      const relief = clampByte(128 + sum * strength)
      const offset = pixelOffset(x, y, width)
      data[offset] = relief
      data[offset + 1] = relief
      data[offset + 2] = relief
    }
  }
}

const filmGrain = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const strength = clamp(values.amount, 0, 100) / 100
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = pixelOffset(x, y, width)
      const delta = (grainNoise(x, y) * 2 - 1) * strength * 64
      data[offset] = clampByte((data[offset] ?? 0) + delta)
      data[offset + 1] = clampByte((data[offset + 1] ?? 0) + delta)
      data[offset + 2] = clampByte((data[offset + 2] ?? 0) + delta)
    }
  }
}

const gammaCorrection = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const gamma = clamp(values.gamma, 0.2, 3)
  const exponent = 1 / gamma
  const table = new Uint8ClampedArray(256)
  for (let value = 0; value < 256; value += 1) {
    table[value] = Math.round(255 * (value / 255) ** exponent)
  }
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = table[data[offset] ?? 0] ?? 0
    data[offset + 1] = table[data[offset + 1] ?? 0] ?? 0
    data[offset + 2] = table[data[offset + 2] ?? 0] ?? 0
  }
}

const grayscale = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const mix = clamp(values.amount, 0, 100) / 100
  for (let offset = 0; offset < data.length; offset += 4) {
    const red = data[offset] ?? 0
    const green = data[offset + 1] ?? 0
    const blue = data[offset + 2] ?? 0
    const tone = luma(red, green, blue)
    data[offset] = clampByte(red * (1 - mix) + tone * mix)
    data[offset + 1] = clampByte(green * (1 - mix) + tone * mix)
    data[offset + 2] = clampByte(blue * (1 - mix) + tone * mix)
  }
}

const halftone = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const source = new Uint8ClampedArray(data)
  const spacing = clamp(Math.round(values.dotSize), 2, 32)
  const radians = (clamp(values.angle, -90, 90) * Math.PI) / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5
      const py = y + 0.5
      const u = px * cosine + py * sine
      const v = -px * sine + py * cosine
      const cellX = (Math.floor(u / spacing) + 0.5) * spacing
      const cellY = (Math.floor(v / spacing) + 0.5) * spacing
      const sampleX = Math.floor(cellX * cosine - cellY * sine)
      const sampleY = Math.floor(cellX * sine + cellY * cosine)
      const sample = offsetAt(sampleX, sampleY, width, height)
      const tone = luma(source[sample] ?? 0, source[sample + 1] ?? 0, source[sample + 2] ?? 0)
      const ink = 1 - tone / 255
      const radius = spacing * Math.SQRT1_2 * Math.sqrt(ink)
      const dx = u - cellX
      const dy = v - cellY
      const dark = Math.sqrt(dx * dx + dy * dy) <= radius
      const offset = pixelOffset(x, y, width)
      data[offset] = dark ? 0 : 255
      data[offset + 1] = dark ? 0 : 255
      data[offset + 2] = dark ? 0 : 255
    }
  }
}

const hueToChannel = (p: number, q: number, channel: number): number => {
  let t = channel
  if (t < 0) t += 1
  if (t > 1) t -= 1
  if (t < 1 / 6) return p + (q - p) * 6 * t
  if (t < 1 / 2) return q
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
  return p
}

const rgbToHsl = (red: number, green: number, blue: number): readonly [number, number, number] => {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return [0, 0, lightness]
  const delta = max - min
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let hue = 0
  if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0)
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  return [hue / 6, saturation, lightness]
}

const hslToRgb = (
  hue: number,
  saturation: number,
  lightness: number,
): readonly [number, number, number] => {
  if (saturation === 0) {
    const tone = clampByte(lightness * 255)
    return [tone, tone, tone]
  }
  const q =
    lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation
  const p = 2 * lightness - q
  return [
    clampByte(hueToChannel(p, q, hue + 1 / 3) * 255),
    clampByte(hueToChannel(p, q, hue) * 255),
    clampByte(hueToChannel(p, q, hue - 1 / 3) * 255),
  ]
}

const hueShift = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const hueDelta = clamp(values.hue, -180, 180) / 360
  const saturation = clamp(values.saturation, 0, 200) / 100
  for (let offset = 0; offset < data.length; offset += 4) {
    const [hue, sourceSaturation, lightness] = rgbToHsl(
      data[offset] ?? 0,
      data[offset + 1] ?? 0,
      data[offset + 2] ?? 0,
    )
    let nextHue = hue + hueDelta
    if (nextHue < 0) nextHue += 1
    if (nextHue > 1) nextHue -= 1
    const [red, green, blue] = hslToRgb(
      nextHue,
      clamp(sourceSaturation * saturation, 0, 1),
      lightness,
    )
    data[offset] = red
    data[offset + 1] = green
    data[offset + 2] = blue
  }
}

const invert = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const mix = clamp(values.amount, 0, 100) / 100
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = clampByte((data[offset] ?? 0) * (1 - mix) + (255 - (data[offset] ?? 0)) * mix)
    data[offset + 1] = clampByte(
      (data[offset + 1] ?? 0) * (1 - mix) + (255 - (data[offset + 1] ?? 0)) * mix,
    )
    data[offset + 2] = clampByte(
      (data[offset + 2] ?? 0) * (1 - mix) + (255 - (data[offset + 2] ?? 0)) * mix,
    )
  }
}

const sketch = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const tone = new Uint8ClampedArray(width * height)
  for (let index = 0; index < tone.length; index += 1) {
    const offset = index * 4
    tone[index] = Math.round(luma(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0))
  }
  const inverted = new Uint8ClampedArray(data.length)
  for (let index = 0; index < tone.length; index += 1) {
    const value = 255 - (tone[index] ?? 0)
    const offset = index * 4
    inverted[offset] = value
    inverted[offset + 1] = value
    inverted[offset + 2] = value
    inverted[offset + 3] = 255
  }
  boxBlur(inverted, width, height, clamp(Math.round(Math.min(width, height) / 80), 1, 12))
  const strength = clamp(values.amount, 0, 100) / 100
  for (let index = 0; index < tone.length; index += 1) {
    const offset = index * 4
    const blurred = inverted[offset] ?? 0
    const denominator = 255 - blurred
    const dodge = denominator <= 1 ? 255 : Math.min(255, ((tone[index] ?? 0) * 255) / denominator)
    const value = clampByte(255 + (dodge - 255) * strength)
    data[offset] = value
    data[offset + 1] = value
    data[offset + 2] = value
  }
}

const pixelate = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const block = clamp(Math.round(values.blockSize), 1, 64)
  for (let top = 0; top < height; top += block) {
    const bottom = Math.min(height, top + block)
    for (let left = 0; left < width; left += block) {
      const right = Math.min(width, left + block)
      const count = (right - left) * (bottom - top)
      let red = 0
      let green = 0
      let blue = 0
      let alpha = 0
      for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) {
          const offset = pixelOffset(x, y, width)
          red += data[offset] ?? 0
          green += data[offset + 1] ?? 0
          blue += data[offset + 2] ?? 0
          alpha += data[offset + 3] ?? 0
        }
      }
      const averageRed = Math.round(red / count)
      const averageGreen = Math.round(green / count)
      const averageBlue = Math.round(blue / count)
      const averageAlpha = Math.round(alpha / count)
      for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) {
          const offset = pixelOffset(x, y, width)
          data[offset] = averageRed
          data[offset + 1] = averageGreen
          data[offset + 2] = averageBlue
          data[offset + 3] = averageAlpha
        }
      }
    }
  }
}

const posterize = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const levels = clamp(Math.round(values.levels), 2, 16)
  const steps = levels - 1
  const table = new Uint8ClampedArray(256)
  for (let value = 0; value < 256; value += 1) {
    table[value] = Math.round((Math.round((value / 255) * steps) / steps) * 255)
  }
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = table[data[offset] ?? 0] ?? 0
    data[offset + 1] = table[data[offset + 1] ?? 0] ?? 0
    data[offset + 2] = table[data[offset + 2] ?? 0] ?? 0
  }
}

const sepia = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const mix = clamp(values.amount, 0, 100) / 100
  for (let offset = 0; offset < data.length; offset += 4) {
    const red = data[offset] ?? 0
    const green = data[offset + 1] ?? 0
    const blue = data[offset + 2] ?? 0
    const sepiaRed = 0.393 * red + 0.769 * green + 0.189 * blue
    const sepiaGreen = 0.349 * red + 0.686 * green + 0.168 * blue
    const sepiaBlue = 0.272 * red + 0.534 * green + 0.131 * blue
    data[offset] = clampByte(red * (1 - mix) + sepiaRed * mix)
    data[offset + 1] = clampByte(green * (1 - mix) + sepiaGreen * mix)
    data[offset + 2] = clampByte(blue * (1 - mix) + sepiaBlue * mix)
  }
}

const sharpen = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const source = new Uint8ClampedArray(data)
  const strength = clamp(values.amount, 0, 100) / 100
  const center = 1 + 4 * strength
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = pixelOffset(x, y, width)
      const left = offsetAt(x - 1, y, width, height)
      const right = offsetAt(x + 1, y, width, height)
      const up = offsetAt(x, y - 1, width, height)
      const down = offsetAt(x, y + 1, width, height)
      for (let channel = 0; channel < 3; channel += 1) {
        const value = (source[offset + channel] ?? 0) * center
        const around =
          (source[left + channel] ?? 0) +
          (source[right + channel] ?? 0) +
          (source[up + channel] ?? 0) +
          (source[down + channel] ?? 0)
        data[offset + channel] = clampByte(value - around * strength)
      }
    }
  }
}

const solarize = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const threshold = clamp(Math.round(values.threshold), 0, 255)
  for (let offset = 0; offset < data.length; offset += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      const value = data[offset + channel] ?? 0
      if (value > threshold) data[offset + channel] = 255 - value
    }
  }
}

const thresholdImage = (data: Uint8ClampedArray, values: ImageEffectValues): void => {
  const threshold = clamp(Math.round(values.threshold), 0, 255)
  for (let offset = 0; offset < data.length; offset += 4) {
    const tone = luma(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0)
    const value = tone >= threshold ? 255 : 0
    data[offset] = value
    data[offset + 1] = value
    data[offset + 2] = value
  }
}

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  if (edge0 === edge1) return value < edge0 ? 0 : 1
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

const vignette = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  const amount = clamp(values.amount, 0, 100) / 100
  const centerX = width / 2
  const centerY = height / 2
  const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x + 0.5 - centerX) / maxDistance
      const ny = (y + 0.5 - centerY) / maxDistance
      const distance = Math.sqrt(nx * nx + ny * ny)
      const darkness = 1 - amount * smoothstep(0.35, 0.95, distance)
      const offset = pixelOffset(x, y, width)
      data[offset] = clampByte((data[offset] ?? 0) * darkness)
      data[offset + 1] = clampByte((data[offset + 1] ?? 0) * darkness)
      data[offset + 2] = clampByte((data[offset + 2] ?? 0) * darkness)
    }
  }
}

/**
 * Apply the selected effect to an RGBA buffer in place. Pure and synchronous,
 * so tests and the job share exactly the same pixels.
 */
export const applyEffect = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  values: ImageEffectValues,
): void => {
  if (!isFrame(data, width, height)) return
  switch (values.effect) {
    case "blur":
      boxBlur(data, width, height, values.radius)
      return
    case "colorize":
      colorize(data, values)
      return
    case "duotone":
      duotone(data, values)
      return
    case "edges":
      edgeDetection(data, width, height, values)
      return
    case "emboss":
      emboss(data, width, height, values)
      return
    case "grain":
      filmGrain(data, width, height, values)
      return
    case "gamma":
      gammaCorrection(data, values)
      return
    case "grayscale":
      grayscale(data, values)
      return
    case "halftone":
      halftone(data, width, height, values)
      return
    case "hue-saturation":
      hueShift(data, values)
      return
    case "invert":
      invert(data, values)
      return
    case "sketch":
      sketch(data, width, height, values)
      return
    case "pixelate":
      pixelate(data, width, height, values)
      return
    case "posterize":
      posterize(data, values)
      return
    case "sepia":
      sepia(data, values)
      return
    case "sharpen":
      sharpen(data, width, height, values)
      return
    case "solarize":
      solarize(data, values)
      return
    case "threshold":
      thresholdImage(data, values)
      return
    case "vignette":
      vignette(data, width, height, values)
      return
    default:
      return
  }
}

/** The colour a duotone uses at either end, for receipts and tests. */
export const duotoneColors = (
  values: ImageEffectValues,
): { readonly dark: ImageRgb; readonly light: ImageRgb } => ({
  dark: parseHexColor(values.darkColor) ?? { r: 29, g: 43, b: 83 },
  light: parseHexColor(values.lightColor) ?? { r: 242, g: 193, b: 78 },
})
