import { B, defineJob } from "@liteutils/toolkit"
import { bytesFromBase64 } from "../_shared/bytes.ts"
import { meta } from "./meta.ts"

interface Decoded {
  readonly text: string
  readonly width: number
  readonly height: number
}

/**
 * The frozen canvas decoder: an ImageBitmap when available, otherwise an
 * object URL, then jsQR over the scaled pixels. This must stay on the main
 * thread because it needs a real canvas.
 */
const decodeImage = async (file: File): Promise<Decoded> => {
  if (typeof document === "undefined") {
    throw new Error("The QR scanner needs a browser canvas.")
  }
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")

  let source: CanvasImageSource
  let width = 0
  let height = 0
  let release: (() => void) | undefined

  let bitmap: ImageBitmap | null = null
  if (typeof createImageBitmap === "function") {
    try {
      bitmap = await createImageBitmap(file)
    } catch {
      bitmap = null
    }
  }

  if (bitmap !== null) {
    source = bitmap
    width = bitmap.width
    height = bitmap.height
    release = () => bitmap?.close()
  } else {
    const url = URL.createObjectURL(file)
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image()
        element.addEventListener("load", () => resolve(element), { once: true })
        element.addEventListener(
          "error",
          () => reject(new Error("The image could not be opened.")),
          { once: true },
        )
        element.src = url
      })
      source = image
      width = image.naturalWidth
      height = image.naturalHeight
    } catch (cause) {
      URL.revokeObjectURL(url)
      throw cause
    }
    release = () => URL.revokeObjectURL(url)
  }

  try {
    if (width === 0 || height === 0) throw new Error("The image has no readable pixels.")
    const scale = Math.min(1, 2048 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const jsQR = (await import("jsqr")).default
    const result = jsQR(pixels.data, pixels.width, pixels.height, {
      inversionAttempts: "attemptBoth",
    })
    if (result === null) throw new Error("No QR code found in this image.")
    return { text: result.data, width: canvas.width, height: canvas.height }
  } finally {
    release?.()
  }
}

const testCode = async (payload: string): Promise<File> => {
  const qrcode = await import("qrcode")
  const dataUrl = await qrcode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 4,
    width: 640,
    type: "image/png",
  })
  const comma = dataUrl.indexOf(",")
  if (comma < 0) throw new Error("The test QR image could not be encoded.")
  const png = bytesFromBase64(dataUrl.slice(comma + 1))
  return new File([Uint8Array.from(png)], "payload-test.png", { type: "image/png" })
}

export default defineJob(meta, {
  runsIn: "main",
  run: async (input, ctx) => {
    const file = input.files[0]
    const payload = input.values.payload.trim()
    let source: File
    let sourceLabel: string
    if (file !== undefined) {
      source = file
      sourceLabel = file.name
    } else if (payload.length > 0) {
      ctx.progress(20, "Generating test code")
      source = await testCode(payload)
      sourceLabel = "generated test code"
    } else {
      throw new Error("Stage a QR image, or enter a payload to generate a test code.")
    }

    try {
      ctx.progress(55, "Scanning")
      const result = await decodeImage(source)
      const text = [
        "Decoded text:",
        result.text,
        "",
        `Source: ${sourceLabel} · ${result.width}×${result.height} px`,
      ].join("\n")
      ctx.progress(100, "Done")
      return {
        primaryText: text,
        blocks: [
          B.code("text", result.text, { fileName: "qr.txt" }),
          B.stats([
            ["Source", sourceLabel],
            ["Size", `${result.width}×${result.height} px`],
            ["Characters", String(result.text.length)],
          ]),
        ],
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The QR scan could not finish."
      const text = [
        "No QR code found.",
        message === "No QR code found in this image."
          ? "Try a sharper, closer image with the code square to the frame."
          : message,
        "",
        `Source: ${sourceLabel}`,
        payload.length > 0 && file !== undefined
          ? "Tip: remove the image to run the payload as a generated test code."
          : "",
      ]
        .filter((line) => line.length > 0)
        .join("\n")
      ctx.progress(100, "Done")
      return {
        primaryText: text,
        blocks: [B.notice("warn", "No QR code found.", text.split("\n").slice(1).join(" "))],
      }
    }
  },
})
