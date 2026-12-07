/**
 * Deterministic RGBA texture generation for the pattern-generator job. The
 * functions are pure and testable in Node; only `index.ts` touches a canvas.
 */

export const PATTERN_KINDS = ["background", "mesh", "noise", "pattern"] as const
export type PatternKind = (typeof PATTERN_KINDS)[number]

export const PATTERN_SHAPES = ["dots", "stripes", "grid"] as const
export type PatternShape = (typeof PATTERN_SHAPES)[number]

export interface PatternInput {
  readonly kind: PatternKind
  readonly shape: PatternShape
  readonly width: number
  readonly height: number
  readonly color1: string
  readonly color2: string
  readonly color3: string
  readonly scale: number
  readonly angle: number
  readonly seed: number
}

interface Rgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

const FALLBACK: Rgb = { r: 33, g: 29, b: 23 }

export const parseColor = (value: string): Rgb => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return FALLBACK
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

export const mixColor = (left: Rgb, right: Rgb, amount: number): Rgb => {
  const t = Math.max(0, Math.min(1, amount))
  return {
    r: Math.round(left.r + (right.r - left.r) * t),
    g: Math.round(left.g + (right.g - left.g) * t),
    b: Math.round(left.b + (right.b - left.b) * t),
  }
}

const seededRandom = (seed: number): (() => number) => {
  let state = (Math.trunc(seed) ^ 0x9e3779b9) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

const hash = (x: number, y: number, seed: number): number => {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 69069)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4_294_967_296
}

const smoothStep = (value: number): number => value * value * (3 - 2 * value)

const valueNoise = (x: number, y: number, seed: number): number => {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = smoothStep(x - x0)
  const fy = smoothStep(y - y0)
  const top = hash(x0, y0, seed) + (hash(x0 + 1, y0, seed) - hash(x0, y0, seed)) * fx
  const bottom = hash(x0, y0 + 1, seed) + (hash(x0 + 1, y0 + 1, seed) - hash(x0, y0 + 1, seed)) * fx
  return top + (bottom - top) * fy
}

const fbm = (x: number, y: number, seed: number): number => {
  let value = 0
  let amplitude = 0.55
  let frequency = 1
  let total = 0
  for (let octave = 0; octave < 4; octave += 1) {
    value += valueNoise(x * frequency, y * frequency, seed + octave * 101) * amplitude
    total += amplitude
    amplitude *= 0.5
    frequency *= 2
  }
  return value / total
}

export const renderTexture = (input: PatternInput): Uint8ClampedArray => {
  const width = Math.max(1, Math.round(input.width))
  const height = Math.max(1, Math.round(input.height))
  const data = new Uint8ClampedArray(width * height * 4)
  const first = parseColor(input.color1)
  const second = parseColor(input.color2)
  const third = parseColor(input.color3)
  const scale = Math.max(1, Math.min(100, input.scale))
  const angle = (input.angle * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const random = seededRandom(input.seed)
  const blobs = Array.from({ length: 4 }, (_, index) => ({
    x: random(),
    y: random(),
    color: [first, second, third][index % 3] ?? first,
  }))

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / Math.max(1, width - 1)
      const v = y / Math.max(1, height - 1)
      let color: Rgb
      switch (input.kind) {
        case "background": {
          const t = Math.max(0, Math.min(1, (u - 0.5) * cos + (v - 0.5) * sin + 0.5))
          const base =
            t < 0.5 ? mixColor(first, second, t * 2) : mixColor(second, third, (t - 0.5) * 2)
          const grain = (hash(x, y, input.seed) - 0.5) * 8
          color = { r: base.r + grain, g: base.g + grain, b: base.b + grain }
          break
        }
        case "mesh": {
          let r = 0
          let g = 0
          let b = 0
          let total = 0
          const radius = 0.08 + scale / 500
          for (const blob of blobs) {
            const dx = u - blob.x
            const dy = v - blob.y
            const weight = 1 / (1 + ((dx * dx + dy * dy) / (radius * radius)) * 8)
            r += blob.color.r * weight
            g += blob.color.g * weight
            b += blob.color.b * weight
            total += weight
          }
          color = { r: r / total, g: g / total, b: b / total }
          break
        }
        case "noise": {
          const frequency = 2 + scale / 8
          const value = fbm(u * frequency, v * frequency, input.seed)
          const base = mixColor(first, second, value)
          color = value > 0.68 ? mixColor(base, third, (value - 0.68) * 2) : base
          break
        }
        case "pattern": {
          const period = Math.max(4, Math.round(96 - scale * 0.7))
          if (input.shape === "stripes") {
            const position = (x * cos + y * sin) / period
            const band = Math.floor(position) % 2
            color = band === 0 ? first : second
          } else if (input.shape === "grid") {
            const line = Math.max(1, Math.round(period * 0.08))
            const onX = x % period < line
            const onY = y % period < line
            color = onX || onY ? second : first
            if (onX && onY) color = third
          } else {
            const cell = period
            const radius = Math.max(1.5, cell * 0.18)
            const cx = (x % cell) - cell / 2
            const cy = (y % cell) - cell / 2
            color = cx * cx + cy * cy <= radius * radius ? second : first
            if ((x + y) % (cell * 2) === 0) color = third
          }
          break
        }
      }
      const offset = (y * width + x) * 4
      data[offset] = Math.max(0, Math.min(255, color.r))
      data[offset + 1] = Math.max(0, Math.min(255, color.g))
      data[offset + 2] = Math.max(0, Math.min(255, color.b))
      data[offset + 3] = 255
    }
  }
  return data
}
