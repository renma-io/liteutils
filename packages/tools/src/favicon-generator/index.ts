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

const FAVICON_SIZES = [16, 32, 48, 192, 512] as const
const DEFAULT_BACKGROUND = "#E4572E"

export type IconOutput = "all" | "app" | "ico"

/** The pixel sizes rendered for each output contract. */
export const iconSizesFor = (output: IconOutput): ReadonlyArray<number> => {
  if (output === "app") return [180, 192, 512, 1024]
  if (output === "ico") return [16, 32, 48]
  return FAVICON_SIZES
}

/** The first Unicode character of the fallback letter, or L. */
export const iconGlyph = (letter: string): string => Array.from(letter.trim())[0] ?? "L"

/** The frozen ZIP name: the source/stem plus `-icons.zip`. */
export const iconArchiveName = (fileName: string | undefined, letter: string): string =>
  withSuffix(fileName ?? `letter-${iconGlyph(letter)}`, "-icons", "zip")

export const appIconArchiveName = (fileName: string | undefined, letter: string): string =>
  withSuffix(fileName ?? `letter-${iconGlyph(letter)}`, "-app-icons", "zip")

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
  const source = input.values.source
  const output = input.values.output
  if (source === "image" && file === undefined) {
    throw new ImageInputError("Drop a PNG, JPEG or SVG to make an ICO.")
  }
  if (file !== undefined) requireImageFile(file)
  abortIfNeeded(signal)
  progress(8, "Reading source")
  let decoded: Awaited<ReturnType<typeof decodeImage>> | undefined
  try {
    if (source !== "letter" && file !== undefined) decoded = await decodeImage(file)
    const sizes = iconSizesFor(output)
    const pngs = new Map<number, Uint8Array>()
    for (const [index, size] of sizes.entries()) {
      abortIfNeeded(signal)
      progress(15 + Math.round((index / sizes.length) * 60), `Drawing ${size}px icon`)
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
    const sourceLabel =
      decoded === undefined ? `the letter ${glyph}` : (file?.name ?? "the source image")
    abortIfNeeded(signal)

    if (output === "ico") {
      const ico = buildIco([16, 32, 48], [png(16), png(32), png(48)])
      progress(100, "Done")
      return {
        blocks: [
          B.file(
            "favicon.ico",
            "image/x-icon",
            new File([Uint8Array.from(ico)], "favicon.ico", { type: "image/x-icon" }),
          ),
          B.stats([
            ["Icons", "16 / 32 / 48 px"],
            ["Source", decoded === undefined ? `Letter ${glyph}` : sourceLabel],
            ["File", `${(ico.byteLength / 1024).toFixed(1)} KB`],
          ]),
        ],
        primaryText: `Generated favicon.ico from ${sourceLabel}.`,
      }
    }

    progress(80, "Packing icons")
    if (output === "app") {
      const zipped = await zipBytes([
        { name: "apple-touch-icon-180.png", bytes: png(180) },
        { name: "icon-192.png", bytes: png(192) },
        { name: "icon-512.png", bytes: png(512) },
        { name: "icon-1024.png", bytes: png(1024) },
      ])
      abortIfNeeded(signal)
      const archiveName = appIconArchiveName(file?.name, letter)
      progress(100, "Done")
      return {
        blocks: [
          B.file(
            archiveName,
            "application/zip",
            new File([Uint8Array.from(zipped)], archiveName, { type: "application/zip" }),
          ),
          B.stats([
            ["Icons", "180 / 192 / 512 / 1024 px"],
            ["Source", decoded === undefined ? `Letter ${glyph}` : sourceLabel],
            ["ZIP", `${(zipped.byteLength / 1024).toFixed(1)} KB`],
          ]),
        ],
        primaryText: `Generated apple-touch-icon-180.png and icon-192/512/1024.png from ${sourceLabel}.`,
      }
    }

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
          ["Source", decoded === undefined ? `Letter ${glyph}` : sourceLabel],
          ["ZIP", `${(zipped.byteLength / 1024).toFixed(1)} KB`],
        ]),
      ],
      primaryText: `Generated favicon-16/32/48.png, icon-192/512.png, favicon.ico, and site.webmanifest from ${sourceLabel}.`,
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
