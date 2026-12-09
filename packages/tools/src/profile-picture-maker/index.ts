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
  roundedRect,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"
import { drawRect } from "./geometry.ts"

const shapeLabel = (shape: string): string =>
  shape === "circle" ? "Circle" : shape === "rounded" ? "Rounded square" : "Square"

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
    catchImageInput(
      ctx.signal,
      "That photo could not be made into a profile picture.",
      async () => {
        const file = files[0]
        if (file === undefined) {
          return imageInputError("Choose one photo to turn into a profile picture.")
        }
        ctx.progress(10, "Reading the photo")
        const decoded = await decodeImage(file)
        try {
          const size = Math.round(values.size)
          guardCanvas(size, size)
          abortIfNeeded(ctx.signal)
          ctx.progress(35, "Cropping the photo")
          const rect = drawRect(decoded.width, decoded.height, size, values.fit)
          const radius =
            values.shape === "circle"
              ? size / 2
              : values.shape === "rounded"
                ? Math.min(size / 2, Math.round(values.cornerRadius))
                : 0
          const canvas = createCanvas(size, size)
          const context = context2d(canvas)
          context.fillStyle = values.background
          context.fillRect(0, 0, size, size)
          context.save()
          context.beginPath()
          if (values.shape === "circle") {
            context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
            context.closePath()
          } else {
            roundedRect(context, 0, 0, size, size, radius)
          }
          context.clip()
          context.imageSmoothingEnabled = true
          context.imageSmoothingQuality = "high"
          context.drawImage(decoded.source, rect.x, rect.y, rect.width, rect.height)
          context.restore()

          const borderWidth = Math.round(values.borderWidth)
          if (borderWidth > 0) {
            abortIfNeeded(ctx.signal)
            const inset = borderWidth / 2
            context.strokeStyle = values.borderColor
            context.lineWidth = borderWidth
            context.beginPath()
            if (values.shape === "circle") {
              context.arc(size / 2, size / 2, size / 2 - inset, 0, Math.PI * 2)
              context.closePath()
            } else {
              roundedRect(
                context,
                inset,
                inset,
                size - borderWidth,
                size - borderWidth,
                Math.max(0, radius - inset),
              )
            }
            context.stroke()
          }

          abortIfNeeded(ctx.signal)
          ctx.progress(75, "Encoding the profile picture")
          const encoded = await encodeCanvas(canvas, values.format, values.quality / 100)
          const name = `${fileStem(file.name)}-profile.${encoded.extension}`
          ctx.progress(100, "Done")
          return {
            primaryText: `Made a ${size} × ${size} ${values.shape} profile picture from ${file.name} (${values.format.toUpperCase()}${
              borderWidth > 0 ? `, ${borderWidth} px border` : ""
            }).`,
            blocks: [
              B.file(name, encoded.mime, encoded.blob, {
                caption: `${size} × ${size} · ${shapeLabel(values.shape)}`,
              }),
              B.stats([
                ["Output", `${size} × ${size} px`],
                ["Shape", shapeLabel(values.shape)],
                ["Fit", values.fit === "cover" ? "Fill the frame" : "Fit inside"],
                ["Border", borderWidth > 0 ? `${borderWidth} px` : "None"],
                ["Format", values.format.toUpperCase()],
              ]),
              B.notice(
                "info",
                "Made on this device.",
                "The photo is decoded and the avatar is encoded in this tab. Nothing is uploaded.",
              ),
            ],
          }
        } finally {
          decoded.close()
        }
      },
    ),
})
