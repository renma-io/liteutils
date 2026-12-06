import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  buildIco,
  canvasBlob,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  drawContained,
  drawLetterIcon,
  ImageInputError,
  inspectImageDimensions,
  normalizeHexColor,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"
import { zipBytes } from "../_shared/zip.ts"

type FaviconValues = ValuesOf<typeof meta.fields>

const ICON_SIZES = [16, 32, 48, 192, 512] as const
const DEFAULT_BACKGROUND = "#E4572E"

/** The first Unicode character of the fallback letter, or L. */
export const iconGlyph = (letter: string): string => Array.from(letter.trim())[0] ?? "L"

/** The frozen ZIP name: the source/stem plus `-icons.zip`. */
export const iconArchiveName = (fileName: string | undefined, letter: string): string =>
  withSuffix(fileName ?? `letter-${iconGlyph(letter)}`, "-icons", "zip")

/** The frozen web manifest, formatted with two spaces. */
export const iconManifest = (): string =>
  JSON.stringify(
    {
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    },
    null,
    2,
  )

const generateIcons = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: FaviconValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  const letter = input.values.letter.trim() || "L"
  const glyph = iconGlyph(letter)
  const background = normalizeHexColor(input.values.background, DEFAULT_BACKGROUND)
  const shape = input.values.shape
  if (file !== undefined) requireImageFile(file)
  abortIfNeeded(signal)
  progress(8, "Reading source")
  let decoded: Awaited<ReturnType<typeof decodeImage>> | undefined
  try {
    if (file !== undefined) decoded = await decodeImage(file)
    const pngs = new Map<number, Uint8Array>()
    for (const [index, size] of ICON_SIZES.entries()) {
      abortIfNeeded(signal)
      progress(15 + Math.round((index / ICON_SIZES.length) * 60), `Drawing ${size}px icon`)
      const canvas = createCanvas(size, size)
      const context = context2d(canvas)
      if (decoded === undefined) {
        drawLetterIcon(context, size, letter, background, shape)
      } else {
        drawContained(context, decoded, size, size)
      }
      const blob = await canvasBlob(canvas, "image/png")
      pngs.set(size, new Uint8Array(await blob.arrayBuffer()))
    }
    const png = (size: number): Uint8Array => {
      const value = pngs.get(size)
      if (value === undefined) throw new ImageInputError(`Could not render the ${size}px icon.`)
      return value
    }
    abortIfNeeded(signal)
    progress(80, "Packing icons")
    const ico = buildIco([16, 32, 48], [png(16), png(32), png(48)])
    const manifest = new TextEncoder().encode(iconManifest())
    const zipped = await zipBytes([
      { name: "favicon-16.png", bytes: png(16) },
      { name: "favicon-32.png", bytes: png(32) },
      { name: "favicon-48.png", bytes: png(48) },
      { name: "icon-192.png", bytes: png(192) },
      { name: "icon-512.png", bytes: png(512) },
      { name: "favicon.ico", bytes: ico },
      { name: "site.webmanifest", bytes: manifest },
    ])
    abortIfNeeded(signal)
    const archiveName = iconArchiveName(file?.name, letter)
    const source =
      decoded === undefined ? `the letter ${glyph}` : (file?.name ?? "the source image")
    const primaryText = `Generated favicon-16/32/48.png, icon-192/512.png, favicon.ico, and site.webmanifest from ${source}.`
    progress(100, "Done")
    return {
      blocks: [
        B.file(
          archiveName,
          "application/zip",
          new File([Uint8Array.from(zipped)], archiveName, { type: "application/zip" }),
        ),
        B.stats([
          ["Icons", "16 / 32 / 48 / 192 / 512 px"],
          ["Source", decoded === undefined ? `Letter ${glyph}` : source],
          ["ZIP", `${(zipped.byteLength / 1024).toFixed(1)} KB`],
        ]),
      ],
      primaryText,
    }
  } finally {
    decoded?.close()
  }
}

/**
 * Icon rendering uses a canvas, so the port runs on the main thread. The
 * frozen sizes, padding, ICO container, manifest and ZIP names are kept.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not generate these icons", async () =>
      generateIcons(input, ctx.progress, ctx.signal),
    ),
})
