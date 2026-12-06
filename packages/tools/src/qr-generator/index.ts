import { B, defineCompute } from "@liteutils/toolkit"
import { renderQrSvg, type QrErrorCorrectionLevel } from "../_shared/qr.ts"
import { meta } from "./meta.ts"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The QR code could not be encoded."

const errorNotice = (cause: unknown) => ({
  blocks: [B.notice("error", messageOf(cause))],
})

const escapeWifi = (value: string): string => value.replace(/([\\;,:"])/gu, "\\$1")

interface QrPayload {
  readonly payload: string
  readonly label: string
}

const payloadOf = (values: {
  readonly mode: "text" | "url" | "wifi"
  readonly text: string
  readonly url: string
  readonly wifiSsid: string
  readonly wifiPassword: string
  readonly wifiSecurity: "WPA" | "WEP" | "nopass"
  readonly wifiHidden: boolean
}): QrPayload => {
  if (values.mode !== "text" && values.mode !== "url" && values.mode !== "wifi") {
    throw new Error("Choose text, URL, or Wi-Fi for the QR content.")
  }
  if (values.mode === "text") {
    const text = values.text.trim()
    if (text.length === 0) throw new Error("Enter the text to place in the QR code.")
    return { payload: text, label: "Text" }
  }
  if (values.mode === "url") {
    const url = values.url.trim()
    if (url.length === 0) throw new Error("Enter a URL to place in the QR code.")
    return { payload: url, label: "URL" }
  }
  const ssid = values.wifiSsid.trim()
  if (ssid.length === 0) throw new Error("Enter the Wi-Fi network name.")
  const payload = `WIFI:T:${values.wifiSecurity};S:${escapeWifi(ssid)};P:${escapeWifi(values.wifiPassword)};H:${values.wifiHidden ? "true" : "false"};;`
  return { payload, label: "Wi-Fi" }
}

const errorCorrectionLabel = (level: QrErrorCorrectionLevel): string => {
  const recovery = level === "L" ? "7%" : level === "M" ? "15%" : level === "Q" ? "25%" : "30%"
  return `${level} · ${recovery} recovery`
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const { payload, label } = payloadOf(values)
      const size = Math.min(2048, Math.max(128, Math.round(values.size)))
      const level: QrErrorCorrectionLevel =
        values.errorCorrection === "L" ||
        values.errorCorrection === "M" ||
        values.errorCorrection === "Q" ||
        values.errorCorrection === "H"
          ? values.errorCorrection
          : "M"
      const svg = renderQrSvg(payload, {
        errorCorrectionLevel: level,
        margin: 4,
        width: size,
        dark: "#211D17",
        light: "#FFFFFF",
      })

      return {
        primaryText: payload,
        blocks: [
          B.svg(svg, `${label} QR code`, { fileName: "qr-code.svg" }),
          B.stats([
            ["Content", label],
            ["Payload", payload],
            ["Size", `${size} × ${size} px`],
            ["Error correction", errorCorrectionLabel(level)],
            ["Quiet zone", "4 modules"],
          ]),
          B.notice(
            "info",
            "Generated locally.",
            "Use Download SVG for print or Download PNG for a raster copy in the first block. Nothing is uploaded.",
          ),
        ],
      }
    } catch (cause) {
      return errorNotice(cause)
    }
  },
})
