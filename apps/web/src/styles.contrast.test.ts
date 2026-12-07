import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

type Rgba = readonly [number, number, number, number]

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8")

const declarations = (block: string): Readonly<Record<string, Rgba>> => {
  const palette: Record<string, Rgba> = {}
  for (const match of block.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6,8});/gi)) {
    const hex = match[2] ?? ""
    const channels = hex.slice(1).match(/.{2}/g) ?? []
    const [red = "00", green = "00", blue = "00", alpha = "ff"] = channels
    palette[match[1] ?? ""] = [
      Number.parseInt(red, 16),
      Number.parseInt(green, 16),
      Number.parseInt(blue, 16),
      Number.parseInt(alpha, 16) / 255,
    ]
  }
  return palette
}

const light = declarations(css.slice(css.indexOf("@theme"), css.indexOf("/* Explicit theme.")))
const dark = declarations(
  css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf("/* Base primitives.")),
)

const blend = (top: Rgba, bottom: Rgba): Rgba => {
  const alpha = top[3] + bottom[3] * (1 - top[3])
  if (alpha === 0) return [0, 0, 0, 0]
  return [
    (top[0] * top[3] + bottom[0] * bottom[3] * (1 - top[3])) / alpha,
    (top[1] * top[3] + bottom[1] * bottom[3] * (1 - top[3])) / alpha,
    (top[2] * top[3] + bottom[2] * bottom[3] * (1 - top[3])) / alpha,
    alpha,
  ]
}

const luminance = (color: Rgba): number => {
  const channel = (value: number): number => {
    const scaled = value / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2])
}

const contrast = (a: Rgba, b: Rgba): number => {
  const one = luminance(a)
  const two = luminance(b)
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)
}

const tint = (color: Rgba, background: Rgba, alpha: number): Rgba =>
  blend([color[0], color[1], color[2], alpha], background)

const expectations = (name: string, palette: Readonly<Record<string, Rgba>>): void => {
  const at = (token: string): Rgba => {
    const value = palette[token]
    if (value === undefined) throw new Error(`${name}: missing --color-${token}`)
    return value
  }
  const canvas = at("canvas")
  const canvas2 = at("canvas-2")
  const card = at("card")
  const card2 = at("card-2")
  const checks: ReadonlyArray<readonly [string, Rgba, Rgba]> = [
    ["ink-2 on canvas", at("ink-2"), canvas],
    ["ink-3 on canvas", at("ink-3"), canvas],
    ["ink-3 on card-2", at("ink-3"), card2],
    ["ink-4 on canvas", at("ink-4"), canvas],
    ["ink-4 on canvas-2", at("ink-4"), canvas2],
    ["ink-4 on card", at("ink-4"), card],
    ["ok on its tint", at("ok"), tint(at("ok"), card, 0.1)],
    ["warn on its tint", at("warn"), tint(at("warn"), card, 0.1)],
    ["bad on its tint", at("bad"), tint(at("bad"), card, 0.1)],
    ["accent on card", at("accent"), card],
    ["accent on card-2", at("accent"), card2],
    ["accent on soft", at("accent"), tint(at("accent"), card, 0.08)],
    ["on-accent on accent", at("on-accent"), at("accent")],
    ["on-accent on accent-2", at("on-accent"), at("accent-2")],
    ["on-brand on brand", at("on-brand"), at("brand")],
  ]
  for (const [label, foreground, background] of checks) {
    const value = contrast(foreground, background)
    expect(value, `${name}: ${label} is ${value.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  }
}

describe("text tokens", () => {
  it("keeps light-theme text at WCAG AA contrast", () => {
    expectations("light", light)
  })

  it("keeps dark-theme text at WCAG AA contrast", () => {
    expectations("dark", dark)
  })
})
