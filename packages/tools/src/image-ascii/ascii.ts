export const CHARSETS: Readonly<Record<string, string>> = {
  standard: " .:-=+*#%@",
  blocks: " ░▒▓█",
  detailed: " .,:;irsXA253hMHGS#9B&@",
}

export interface AsciiOptions {
  readonly columns: number
  readonly charset: string
  readonly invert: boolean
  readonly aspect: number
}

export interface AsciiArt {
  readonly text: string
  readonly columns: number
  readonly rows: number
  readonly opaque: number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const luminanceAt = (data: Uint8ClampedArray, offset: number): number => {
  const alpha = data[offset + 3] ?? 0
  if (alpha < 8) return 255
  const red = data[offset] ?? 0
  const green = data[offset + 1] ?? 0
  const blue = data[offset + 2] ?? 0
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/**
 * A pure box sample: every output character averages the source pixels under
 * it. Transparent pixels count as white, so a cut-out subject lands on a clean
 * background instead of a random texture.
 */
export const asciiFromPixels = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: AsciiOptions,
): AsciiArt => {
  const columns = Math.round(clamp(options.columns, 1, 2000))
  const aspect = clamp(options.aspect, 0.1, 3)
  const rows = Math.max(1, Math.round((height / Math.max(1, width)) * columns * aspect))
  const glyphs = Array.from(CHARSETS[options.charset] ?? CHARSETS["standard"] ?? " .#")
  const last = glyphs.length - 1
  const lines: Array<string> = []
  let opaque = 0
  for (let row = 0; row < rows; row += 1) {
    let line = ""
    const startY = Math.floor((row * height) / rows)
    const endY = Math.max(startY + 1, Math.floor(((row + 1) * height) / rows))
    for (let column = 0; column < columns; column += 1) {
      const startX = Math.floor((column * width) / columns)
      const endX = Math.max(startX + 1, Math.floor(((column + 1) * width) / columns))
      let total = 0
      let count = 0
      for (let y = startY; y < Math.min(height, endY); y += 1) {
        for (let x = startX; x < Math.min(width, endX); x += 1) {
          const offset = (y * width + x) * 4
          if ((data[offset + 3] ?? 0) >= 8) opaque += 1
          total += luminanceAt(data, offset)
          count += 1
        }
      }
      const value = count === 0 ? 1 : total / count / 255
      const normalized = options.invert ? value : 1 - value
      const index = Math.round(clamp(normalized, 0, 1) * last)
      line += glyphs[index] ?? " "
    }
    lines.push(line)
  }
  return { text: lines.join("\n"), columns, rows, opaque }
}
