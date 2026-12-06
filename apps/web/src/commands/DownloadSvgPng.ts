import { Command } from "effect/ui"
import { Effect, Schema } from "effect"

const rasterize = async (svg: string, fileName: string): Promise<boolean> => {
  if (typeof document === "undefined" || typeof Image === "undefined") return false
  const source = new Blob([svg], { type: "image/svg+xml" })
  const sourceUrl = URL.createObjectURL(source)
  try {
    const image = new Image()
    const loaded = new Promise<boolean>((resolve) => {
      image.addEventListener("load", () => resolve(true), { once: true })
      image.addEventListener("error", () => resolve(false), { once: true })
    })
    image.src = sourceUrl
    if (!(await loaded)) return false
    const width = Math.max(1, image.naturalWidth || 1024)
    const height = Math.max(1, image.naturalHeight || 1024)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (context === null) return false
    context.drawImage(image, 0, 0, width, height)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
    if (png === null) return false
    const pngUrl = URL.createObjectURL(png)
    const anchor = document.createElement("a")
    anchor.href = pngUrl
    anchor.download = `${fileName.replace(/\.[^.]+$/, "") || "image"}.png`
    anchor.rel = "noopener"
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(pngUrl), 10_000)
    return true
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}

/** Rasterise an SVG result at its natural size and save it as a PNG. */
export class DownloadSvgPng extends Command.Service<DownloadSvgPng>()(
  "@liteutils/web/DownloadSvgPng",
  {
    args: { svg: Schema.String, fileName: Schema.String },
    success: Schema.Boolean,
  },
) {
  static readonly layer = DownloadSvgPng.toLayer(
    Effect.succeed(({ svg, fileName }) =>
      Effect.promise(() => rasterize(svg, fileName).catch(() => false)),
    ),
  )
}
