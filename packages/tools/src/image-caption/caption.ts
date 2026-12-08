import { clamp } from "../_shared/image.ts"

export type CaptionMode = "caption" | "text" | "meme"
export type CaptionPosition = "top" | "center" | "bottom"

const MAX_FONT = 220
const MIN_FONT = 12

/** A percentage of the image height, kept readable on both tiny and huge images. */
export const captionFontSize = (imageHeight: number, percent: number): number =>
  Math.round(clamp((imageHeight * clamp(percent, 2, 20)) / 100, MIN_FONT, MAX_FONT))

/** A percentage of the shorter side, kept inside the image. */
export const captionPadding = (imageWidth: number, imageHeight: number, percent: number): number =>
  Math.max(6, Math.round(Math.min(imageWidth, imageHeight) * (clamp(percent, 0, 15) / 100)))

export interface TextMeasure {
  (text: string): number
}

const splitLongWord = (
  word: string,
  maxWidth: number,
  measure: TextMeasure,
): ReadonlyArray<string> => {
  const parts: Array<string> = []
  let current = ""
  for (const character of word) {
    const candidate = `${current}${character}`
    if (current.length > 0 && measure(candidate) > maxWidth) {
      parts.push(current)
      current = character
    } else {
      current = candidate
    }
  }
  if (current.length > 0) parts.push(current)
  return parts
}

/**
 * Wrap one or more paragraphs to a pixel width. Explicit newlines are kept,
 * words wrap at spaces, and a single word wider than the line is split by
 * character so a long URL cannot run off the canvas.
 */
export const wrapText = (
  text: string,
  maxWidth: number,
  measure: TextMeasure,
): ReadonlyArray<string> => {
  const width = Math.max(1, maxWidth)
  const lines: Array<string> = []
  for (const paragraph of text.replaceAll("\r\n", "\n").split("\n")) {
    const words = paragraph
      .trim()
      .split(/\s+/u)
      .filter((word) => word.length > 0)
    if (words.length === 0) {
      lines.push("")
      continue
    }
    let current = ""
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (measure(candidate) <= width || current.length === 0) {
        if (measure(candidate) > width && current.length === 0) {
          const parts = splitLongWord(word, width, measure)
          for (const [index, part] of parts.entries()) {
            if (index === parts.length - 1) current = part
            else lines.push(part)
          }
        } else {
          current = candidate
        }
        continue
      }
      lines.push(current)
      current = word
      if (measure(current) > width) {
        const parts = splitLongWord(current, width, measure)
        current = parts[0] ?? ""
        for (const part of parts.slice(1)) lines.push(part)
      }
    }
    if (current.length > 0) lines.push(current)
  }
  return lines
}

export const captionLineHeight = (fontSize: number, mode: CaptionMode): number =>
  Math.round(fontSize * (mode === "meme" ? 1.12 : 1.24))

/** The top of the caption block, or of the top/bottom meme line group. */
export const captionBlockTop = (input: {
  readonly imageHeight: number
  readonly blockHeight: number
  readonly position: CaptionPosition
  readonly padding: number
}): number => {
  const { imageHeight, blockHeight, position, padding } = input
  if (position === "top") return padding
  if (position === "bottom") return Math.max(padding, imageHeight - blockHeight - padding)
  return Math.max(padding, Math.round((imageHeight - blockHeight) / 2))
}

/** The baseline of the first line inside a block. */
export const firstBaseline = (
  blockTop: number,
  fontSize: number,
  band: boolean,
  padding: number,
): number => blockTop + Math.round(fontSize * 0.92) + (band ? Math.round(padding / 2) : 0)

export const captionReceipt = (input: {
  readonly mode: CaptionMode
  readonly sourceName: string
  readonly width: number
  readonly height: number
  readonly outputName: string
  readonly outputBytes: number
  readonly lines: number
}): string => {
  const action =
    input.mode === "meme"
      ? "Made a meme from"
      : input.mode === "caption"
        ? "Added a caption to"
        : "Added text to"
  const format =
    input.outputBytes < 1024
      ? `${input.outputBytes} B`
      : `${Math.round(input.outputBytes / 1024)} KB`
  return [
    `${action} ${input.sourceName} (${input.width} × ${input.height}).`,
    `Text lines: ${input.lines}`,
    `Output: ${input.outputName} (${format})`,
    "The image stayed in memory until this download. Nothing was uploaded.",
  ].join("\n")
}
