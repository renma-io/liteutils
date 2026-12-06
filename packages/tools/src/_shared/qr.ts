/**
 * Synchronous QR rendering shared by the QR tools.
 *
 * `qrcode` only builds the module matrix for us; the SVG is written here so the
 * result is deterministic, has no DOM dependency and does not need the
 * callback/promise renderer (or its PNG/Canvas path). The path data uses the
 * same runs as the library renderer, which keeps visual output stable.
 */

import { create } from "qrcode"
import type { QRCodeMaskPattern } from "qrcode"

export type QrErrorCorrectionLevel = "L" | "M" | "Q" | "H"

export interface QrSvgOptions {
  readonly errorCorrectionLevel?: QrErrorCorrectionLevel
  /** Quiet-zone width in modules. Defaults to 4, the QR specification minimum. */
  readonly margin?: number
  /** Rendered pixel width and height. Omit for a responsive SVG. */
  readonly width?: number
  /** Module color as #RGB, #RGBA, #RRGGBB or #RRGGBBAA. */
  readonly dark?: string
  /** Background color in the same formats. Defaults to opaque white. */
  readonly light?: string
  readonly maskPattern?: QRCodeMaskPattern
}

interface SvgColor {
  readonly hex: string
  readonly opacity: number
}

const expandHexPart = (part: string): string => (part.length === 1 ? `${part}${part}` : part)

const svgColor = (value: string): SvgColor => {
  const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.exec(value.trim())
  if (match === null) throw new Error(`"${value}" is not a hex color like #211D17.`)
  let hex = match[1] ?? ""
  if (hex.length === 3 || hex.length === 4) {
    hex = Array.from(hex).map(expandHexPart).join("")
  }
  const alpha =
    hex.length === 4
      ? Number.parseInt(hex.slice(3, 4), 16) / 15
      : hex.length === 8
        ? Number.parseInt(hex.slice(6, 8), 16) / 255
        : 1
  return { hex: `#${hex.slice(0, 6).toUpperCase()}`, opacity: alpha }
}

const opacityAttribute = (property: "fill" | "stroke", opacity: number): string => {
  if (opacity >= 1) return ""
  const value = Math.round(opacity * 1000) / 1000
  return ` ${property}-opacity="${value}"`
}

const xmlText = (value: string): string =>
  Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0
      return code > 0x1f || code === 0x09 || code === 0x0a || code === 0x0d
    })
    .join("")

const escapeSvgText = (value: string): string =>
  xmlText(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

const modulePath = (data: Uint8Array, size: number, margin: number): string => {
  let path = ""
  let moveBy = 0
  let newRow = false
  let lineLength = 0

  for (let index = 0; index < data.length; index += 1) {
    const column = index % size
    const row = Math.floor(index / size)
    if (column === 0 && !newRow) newRow = true

    if ((data[index] ?? 0) === 0) {
      moveBy += 1
      continue
    }

    lineLength += 1
    if (!(index > 0 && column > 0 && (data[index - 1] ?? 0) !== 0)) {
      path += newRow ? `M${column + margin} ${0.5 + row + margin}` : `m${moveBy} 0`
      moveBy = 0
      newRow = false
    }
    if (!(column + 1 < size && (data[index + 1] ?? 0) !== 0)) {
      path += `h${lineLength}`
      lineLength = 0
    }
  }
  return path
}

/** Build a complete, deterministic SVG string for the given payload. */
export const renderQrSvg = (payload: string, options: QrSvgOptions = {}): string => {
  if (payload.length === 0) throw new Error("Add text or a URL to encode first.")

  const level = options.errorCorrectionLevel ?? "M"
  if (level !== "L" && level !== "M" && level !== "Q" && level !== "H") {
    throw new Error("Choose error correction L, M, Q or H.")
  }
  const margin = Math.max(0, Math.round(options.margin ?? 4))
  const width = options.width === undefined ? undefined : Math.max(1, Math.round(options.width))
  const code = create(payload, {
    errorCorrectionLevel: level,
    ...(options.maskPattern === undefined ? {} : { maskPattern: options.maskPattern }),
  })
  const size = code.modules.size
  const total = size + margin * 2
  const dark = svgColor(options.dark ?? "#000000")
  const light = svgColor(options.light ?? "#FFFFFF")
  const dimension = width === undefined ? "" : ` width="${width}" height="${width}"`
  const background =
    light.opacity === 0
      ? ""
      : `<rect width="${total}" height="${total}" fill="${light.hex}"${opacityAttribute("fill", light.opacity)}/>`
  const path = modulePath(code.modules.data, size, margin)

  return [
    `<svg xmlns="http://www.w3.org/2000/svg"${dimension} viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR code">`,
    `<title>${escapeSvgText(payload)}</title>`,
    background,
    `<path fill="none" stroke="${dark.hex}" stroke-width="1"${opacityAttribute("stroke", dark.opacity)} d="${path}"/>`,
    "</svg>",
  ].join("")
}
