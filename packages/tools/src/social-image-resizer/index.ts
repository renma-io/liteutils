import { B, defineJob } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  fileStem,
  guardCanvas,
  imageInputError,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"
import { fitRect, targetSize } from "./sizes.ts"

export default defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => {
    try {
      const decoded = await decodeImage(file)
      try {
        return [
          { label: "Size", value: `${decoded.width} × ${decoded.height}` },
          { label: "Type", value: file.type || "image" },
        ]
      } finally {
        decoded.close()
      }
    } catch {
      return [{ label: "Read", value: "Unreadable image" }]
    }
  },
  run: async ({ files, values }, ctx) =>
    catchImageInput(ctx.signal, "Those images could not be resized.", async () => {
      if (files.length === 0) {
        return imageInputError("Choose at least one image to resize.")
      }
      const target = targetSize(values.platform, values.width, values.height)
      guardCanvas(target.width, target.height)
      const blocks: Array<ReturnType<typeof B.file>> = []
      const lines: Array<string> = []
      for (const [index, file] of files.entries()) {
        abortIfNeeded(ctx.signal)
        ctx.progress(5 + Math.round((index / files.length) * 85), `Resizing ${file.name}`)
        const decoded = await decodeImage(file)
        try {
          const rect = fitRect(
            decoded.width,
            decoded.height,
            target.width,
            target.height,
            values.fit,
          )
          const canvas = createCanvas(target.width, target.height)
          const context = context2d(canvas)
          context.fillStyle = values.background
          context.fillRect(0, 0, target.width, target.height)
          context.imageSmoothingEnabled = true
          context.imageSmoothingQuality = "high"
          context.drawImage(decoded.source, rect.x, rect.y, rect.width, rect.height)
          abortIfNeeded(ctx.signal)
          const encoded = await encodeCanvas(canvas, values.format, values.quality / 100)
          const name = `${fileStem(file.name)}-${target.width}x${target.height}.${encoded.extension}`
          blocks.push(
            B.file(name, encoded.mime, encoded.blob, {
              caption: `${target.width} × ${target.height} · ${target.label}`,
            }),
          )
          lines.push(
            `Resized ${file.name} from ${decoded.width}×${decoded.height} to ${target.width}×${target.height} (${target.label}, ${values.format.toUpperCase()}).`,
          )
        } finally {
          decoded.close()
        }
      }
      ctx.progress(100, "Done")
      return {
        ...(lines.length > 0 ? { primaryText: lines.join("\n") } : {}),
        blocks: [
          ...blocks,
          B.stats([
            ["Output", `${target.width} × ${target.height} px`],
            ["Preset", target.label],
            ["Files", String(files.length)],
            ["Fit", values.fit === "cover" ? "Fill the frame" : "Fit inside"],
            ["Format", values.format.toUpperCase()],
          ]),
          B.notice(
            "info",
            "Resized on this device.",
            "Every image is decoded and encoded in this tab. Nothing is uploaded, and the dimensions in the file name make the target obvious.",
          ),
        ],
      }
    }),
})
