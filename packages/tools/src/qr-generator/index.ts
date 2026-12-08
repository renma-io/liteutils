import { B, defineCompute } from "@liteutils/toolkit"
import { renderQrSvg, type QrErrorCorrectionLevel } from "../_shared/qr.ts"
import { meta } from "./meta.ts"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The QR code could not be encoded."

const errorNotice = (cause: unknown) => ({
  blocks: [B.notice("error", messageOf(cause))],
})

const escapeWifi = (value: string): string => value.replace(/([\\;,:"])/gu, "\\$1")

const escapeVcard = (value: string): string =>
  value
    .replace(/\\/gu, "\\\\")
    .replace(/\r?\n/gu, "\\n")
    .replace(/;/gu, "\\;")
    .replace(/,/gu, "\\,")

interface QrPayload {
  readonly payload: string
  readonly label: string
}

const payloadOf = (values: {
  readonly mode: "text" | "url" | "wifi" | "vcard"
  readonly text: string
  readonly url: string
  readonly wifiSsid: string
  readonly wifiPassword: string
  readonly wifiSecurity: "WPA" | "WEP" | "nopass"
  readonly wifiHidden: boolean
  readonly vcardName: string
  readonly vcardOrg: string
  readonly vcardPhone: string
  readonly vcardEmail: string
  readonly vcardUrl: string
}): QrPayload => {
  if (
    values.mode !== "text" &&
    values.mode !== "url" &&
    values.mode !== "wifi" &&
    values.mode !== "vcard"
  ) {
    throw new Error("Choose text, URL, Wi-Fi, or a contact card for the QR content.")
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
  if (values.mode === "wifi") {
    const ssid = values.wifiSsid.trim()
    if (ssid.length === 0) throw new Error("Enter the Wi-Fi network name.")
    const payload = `WIFI:T:${values.wifiSecurity};S:${escapeWifi(ssid)};P:${escapeWifi(values.wifiPassword)};H:${values.wifiHidden ? "true" : "false"};;`
    return { payload, label: "Wi-Fi" }
  }
  const name = values.vcardName.trim()
  if (name.length === 0) throw new Error("Enter the full name for the contact card.")
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${escapeVcard(name)}`]
  if (values.vcardOrg.trim().length > 0) {
    lines.push(`ORG:${escapeVcard(values.vcardOrg.trim())}`)
  }
  if (values.vcardPhone.trim().length > 0) {
    lines.push(`TEL;TYPE=CELL:${escapeVcard(values.vcardPhone.trim())}`)
  }
  if (values.vcardEmail.trim().length > 0) {
    lines.push(`EMAIL:${escapeVcard(values.vcardEmail.trim())}`)
  }
  if (values.vcardUrl.trim().length > 0) {
    lines.push(`URL:${escapeVcard(values.vcardUrl.trim())}`)
  }
  lines.push("END:VCARD")
  return { payload: lines.join("\n"), label: "Contact card" }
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
