export type PlaceholderFormat = "png" | "svg"

export interface PlaceholderValues {
  readonly width: number
  readonly height: number
  readonly label: string
  readonly showSize: boolean
  readonly guides: boolean
  readonly background: string
  readonly foreground: string
  readonly format: PlaceholderFormat
  readonly outputName: string
}

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")

export const labelSize = (width: number, height: number): number =>
  Math.max(12, Math.round(Math.min(width, height) * 0.1))

export const sizeTextSize = (width: number, height: number): number =>
  Math.max(10, Math.round(Math.min(width, height) * 0.045))

export const outputNameForFormat = (requested: string, format: PlaceholderFormat): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : "placeholder"}.${format}`
}

/** Pure SVG builder so the Node suite can check the markup without a DOM. */
export const placeholderSvg = (values: PlaceholderValues): string => {
  const width = Math.max(1, Math.round(values.width))
  const height = Math.max(1, Math.round(values.height))
  const label = values.label.trim()
  const labelPx = labelSize(width, height)
  const sizePx = sizeTextSize(width, height)
  const centreX = width / 2
  const labelY = label.length > 0 && values.showSize ? height * 0.45 : height / 2
  const guides = values.guides
    ? [1, 2]
        .flatMap((third) => [
          `<line x1="${(width * third) / 3}" y1="0" x2="${(width * third) / 3}" y2="${height}" stroke="${escapeXml(values.foreground)}" stroke-opacity="0.12" stroke-width="1"/>`,
          `<line x1="0" y1="${(height * third) / 3}" x2="${width}" y2="${(height * third) / 3}" stroke="${escapeXml(values.foreground)}" stroke-opacity="0.12" stroke-width="1"/>`,
        ])
        .join("")
    : ""
  const labelLine =
    label.length === 0
      ? ""
      : `<text x="${centreX}" y="${labelY}" text-anchor="middle" dominant-baseline="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="${labelPx}" font-weight="600" fill="${escapeXml(values.foreground)}">${escapeXml(label)}</text>`
  const sizeLine = values.showSize
    ? `<text x="${centreX}" y="${label.length > 0 ? labelY + labelPx * 0.9 : height / 2}" text-anchor="middle" dominant-baseline="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${sizePx}" fill="${escapeXml(values.foreground)}" fill-opacity="0.7">${width} × ${height}</text>`
    : ""
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label.length > 0 ? label : `${width} by ${height} placeholder`)}">`,
    `<rect width="${width}" height="${height}" fill="${escapeXml(values.background)}"/>`,
    guides,
    labelLine,
    sizeLine,
    "</svg>",
  ].join("")
}
