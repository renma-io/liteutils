import type { ToolSampleKind } from "@liteutils/domain"

/**
 * Browser-side sample factory used by the "Use this example" action. The
 * samples are intentionally small and generated locally so a first-time
 * visitor can run every file tool without hunting for a fixture.
 */
export const createSampleFile = async (kind: ToolSampleKind): Promise<File> => {
  switch (kind) {
    case "pdf":
      return samplePdf()
    case "image":
      return sampleImage()
    case "audio":
      return sampleWav()
    case "video":
      return sampleVideo()
    case "zip":
      return sampleZip()
    case "encrypted":
      return sampleEncrypted()
    case "qr":
      return sampleQr()
    case "csv":
      return new File(
        [
          "name,role,city,joined\nAda Lovelace,Engineer,London,1843-01-01\nGrace Hopper,Admiral,New York,1943-01-01\nKatherine Johnson,Mathematician,Hampton,1953-01-01\n",
        ],
        "people.csv",
        { type: "text/csv" },
      )
    case "json":
      return new File(
        [
          JSON.stringify(
            [
              { id: 1, name: "Ada", skills: ["math", "writing"] },
              { id: 2, name: "Grace", skills: ["compilers"] },
            ],
            null,
            2,
          ),
        ],
        "people.json",
        { type: "application/json" },
      )
    default:
      return new File(
        ["Liteutils keeps every byte in this tab.\nThis sample is safe to edit.\n"],
        "sample.txt",
        { type: "text/plain" },
      )
  }
}

const samplePdf = async (): Promise<File> => {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const pages = [
    ["Liteutils sample invoice", "Invoice 2026-04 · Account number 4417-2200", "Total: $1,280.00"],
    ["Liteutils sample report", "Prepared for the desk drawer.", "Page two of the sample."],
    ["Liteutils sample appendix", "Everything here stays in your browser.", "Page three."],
  ]
  for (const lines of pages) {
    const page = document.addPage([612, 792])
    lines.forEach((line, index) => {
      page.drawText(line, {
        x: 72,
        y: 700 - index * 32,
        size: index === 0 ? 22 : 12,
        font,
        color: rgb(0.13, 0.11, 0.09),
      })
    })
    page.drawText("DRAFT — Liteutils", {
      x: 72,
      y: 72,
      size: 10,
      font,
      color: rgb(0.45, 0.36, 0.3),
    })
  }
  const bytes = await document.save()
  return new File([new Uint8Array(bytes)], "sample.pdf", { type: "application/pdf" })
}

const sampleImage = async (): Promise<File> => {
  const canvas = document.createElement("canvas")
  canvas.width = 640
  canvas.height = 420
  const context = canvas.getContext("2d")
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
  context.fillStyle = "#F4F0E8"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = "#E4572E"
  context.fillRect(48, 48, 220, 220)
  context.fillStyle = "#2A9D8F"
  context.beginPath()
  context.arc(470, 270, 120, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = "#211D17"
  context.font = "bold 36px Georgia, serif"
  context.fillText("Liteutils", 48, 360)
  context.font = "18px sans-serif"
  context.fillText("sample snapshot · 640 × 420", 48, 388)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (blob === null) throw new Error("The browser could not encode the sample image.")
  return new File([blob], "sample.png", { type: "image/png" })
}

const sampleWav = (): File => {
  const sampleRate = 22050
  const seconds = 2
  const samples = sampleRate * seconds
  const bytes = new Uint8Array(44 + samples * 2)
  const view = new DataView(bytes.buffer)
  const writeString = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }
  writeString(0, "RIFF")
  view.setUint32(4, 36 + samples * 2, true)
  writeString(8, "WAVE")
  writeString(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, "data")
  view.setUint32(40, samples * 2, true)
  for (let index = 0; index < samples; index += 1) {
    const envelope = Math.min(1, index / 800, (samples - index) / 800)
    const value = Math.sin((index / sampleRate) * Math.PI * 2 * 440) * envelope * 0.45
    view.setInt16(44 + index * 2, value * 32767, true)
  }
  return new File([bytes], "sample.wav", { type: "audio/wav" })
}

const sampleVideo = async (): Promise<File> => {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot record a sample video. Drop your own clip instead.")
  }
  const canvas = document.createElement("canvas")
  canvas.width = 320
  canvas.height = 180
  const context = canvas.getContext("2d")
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
  const stream = canvas.captureStream(15)
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm"
  const recorder = new MediaRecorder(stream, { mimeType })
  const chunks: Array<Blob> = []
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })
  recorder.start()
  const startedAt = performance.now()
  await new Promise<void>((resolve) => {
    const draw = () => {
      const elapsed = (performance.now() - startedAt) / 1000
      context.fillStyle = elapsed % 2 < 1 ? "#F4F0E8" : "#EDE6D8"
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.fillStyle = "#211D17"
      context.font = "bold 28px Georgia, serif"
      context.fillText("Liteutils sample", 28, 84)
      context.font = "16px sans-serif"
      context.fillText(`2 second clip · ${elapsed.toFixed(1)}s`, 28, 116)
      if (elapsed < 2) requestAnimationFrame(draw)
      else resolve()
    }
    draw()
  })
  recorder.stop()
  await stopped
  stream.getTracks().forEach((track) => track.stop())
  return new File(chunks, "sample.webm", { type: "video/webm" })
}

const sampleZip = async (): Promise<File> => {
  const { zipSync, strToU8 } = await import("fflate")
  const zipped = zipSync({
    "notes/readme.txt": strToU8("A small sample archive made on the desk.\n"),
    "notes/recipe.txt": strToU8("Screenshot → Resize → Compress → Watermark\n"),
    "data/people.csv": strToU8("name,role\nAda,Engineer\nGrace,Admiral\n"),
  })
  return new File([zipped], "sample.zip", { type: "application/zip" })
}

/**
 * A File Lock sample sealed with the "paper lantern" passphrase that the
 * decrypt-file example uses. The fixed salt and IV keep the fixture
 * deterministic; they are not secrets. Layout matches `signal.ts`:
 * LUTSIG1 magic, 16-byte salt, 12-byte IV, then the AES-GCM ciphertext.
 */
const sampleEncrypted = (): File => {
  const encoded =
    "TFVUU0lHMRUWFxgZGhscHR4fICEiIyQzNDU2Nzg5Ojs8PT7po8hn/WA9vcCwMSZIqQfuUJI++GjvOmFA6flhByXH5jqG2H4ITqBYhCnGlYZ/gzaIo7077isPkBO8vfxKhsb3GBfE41rGHHft2fxXmh7W3GLCuuU1VqvV"
  const binary = atob(encoded)
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return new File([bytes], "launch-notes.txt.enc", { type: "application/octet-stream" })
}

/**
 * A QR image generated from the same example payload the qr-scanner page
 * advertises, so "Use this example" exercises the decoder rather than
 * scanning an unrelated picture.
 */
const sampleQr = async (): Promise<File> => {
  const qrcode = await import("qrcode")
  const dataUrl = await qrcode.toDataURL("https://liteutils.site/liteutils-qr-sample", {
    errorCorrectionLevel: "M",
    margin: 4,
    width: 480,
    type: "image/png",
  })
  const comma = dataUrl.indexOf(",")
  if (comma < 0) throw new Error("The sample QR image could not be encoded.")
  const binary = atob(dataUrl.slice(comma + 1))
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return new File([bytes], "liteutils-qr.png", { type: "image/png" })
}
