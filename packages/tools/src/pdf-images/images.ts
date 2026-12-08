/** pdf.js image kinds: 1 = 1-bit grey, 2 = RGB, 3 = RGBA. */
export const PDF_IMAGE_KIND = { GRAY: 1, RGB: 2, RGBA: 3 } as const

export interface PdfRaster {
  readonly width: number
  readonly height: number
  readonly kind?: number
  readonly data?: Uint8Array | Uint8ClampedArray
  readonly bitmap?: unknown
}

/**
 * Convert a pdf.js decoded image to RGBA order. RGB and RGBA streams are
 * expanded; 1-bit grey data is unpacked with one bit per pixel and each row
 * padded to a byte, matching the PDF image stream layout.
 */
export const rasterToRgba = (raster: PdfRaster): Uint8ClampedArray<ArrayBuffer> | undefined => {
  const width = Math.max(0, Math.round(raster.width))
  const height = Math.max(0, Math.round(raster.height))
  if (width < 1 || height < 1) return undefined
  const pixels = width * height
  const data = raster.data
  if (data === undefined) return undefined
  const rgba = new Uint8ClampedArray(new ArrayBuffer(pixels * 4))
  if (raster.kind === PDF_IMAGE_KIND.RGBA || data.length >= pixels * 4) {
    rgba.set(data.subarray(0, pixels * 4))
    return rgba
  }
  if (raster.kind === PDF_IMAGE_KIND.RGB || data.length >= pixels * 3) {
    for (let index = 0; index < pixels; index += 1) {
      const source = index * 3
      const target = index * 4
      rgba[target] = data[source] ?? 0
      rgba[target + 1] = data[source + 1] ?? 0
      rgba[target + 2] = data[source + 2] ?? 0
      rgba[target + 3] = 255
    }
    return rgba
  }
  if (raster.kind === PDF_IMAGE_KIND.GRAY) {
    const rowBytes = Math.ceil(width / 8)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const byte = data[y * rowBytes + (x >> 3)] ?? 0
        const value = (byte >> (7 - (x & 7))) & 1
        const level = value === 1 ? 255 : 0
        const target = (y * width + x) * 4
        rgba[target] = level
        rgba[target + 1] = level
        rgba[target + 2] = level
        rgba[target + 3] = 255
      }
    }
    return rgba
  }
  return undefined
}

export const imageFileName = (
  stem: string,
  prefix: string,
  page: number,
  index: number,
  extension: string,
): string => `${stem}-${prefix}-p${page}-${index}.${extension}`

/** Indexes are one-based inside a page; pages are one-based for people. */
export const pageLabelFor = (pages: ReadonlyArray<number>): string =>
  pages.map((page) => page + 1).join(", ")
