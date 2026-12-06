import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TEXT = "Liteutils keeps this QR local."
const DEFAULT_URL = "https://liteutils.site"
const DEFAULT_SSID = "Liteutils"
const DEFAULT_WIFI_PASSWORD = "local-only"
const DEFAULT_SIZE = 512

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const sizeOption = (value: string | undefined): number =>
  Math.min(2048, Math.max(128, Math.round(numberOption(value, DEFAULT_SIZE))))

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const isMode = (value: string | undefined): value is "text" | "url" | "wifi" =>
  value === "text" || value === "url" || value === "wifi"

const isSecurity = (value: string | undefined): value is "WPA" | "WEP" | "nopass" =>
  value === "WPA" || value === "WEP" || value === "nopass"

const isErrorCorrection = (value: string | undefined): value is "L" | "M" | "Q" | "H" =>
  value === "L" || value === "M" || value === "Q" || value === "H"

/**
 * Replaces the frozen QR Stamp page. The field ids, defaults, Wi-Fi payload and
 * encoder settings are unchanged; the SVG itself is now produced by the
 * deterministic shared renderer rather than the async callback renderer.
 */
export const meta = defineMeta({
  id: "qr-generator",
  kind: "compute",
  layout: "form",
  icon: "compass",
  output: "text",
  fields: {
    mode: F.choice("Content", "url", [
      ["text", "Text"],
      ["url", "URL"],
      ["wifi", "Wi-Fi network"],
    ]),
    text: F.text("Text", DEFAULT_TEXT, {
      multiline: true,
      hint: "Used in text mode.",
    }),
    url: F.text("URL", DEFAULT_URL, {
      hint: "Used in URL mode.",
    }),
    wifiSsid: F.text("Wi-Fi name", DEFAULT_SSID),
    wifiPassword: F.text("Wi-Fi password", DEFAULT_WIFI_PASSWORD),
    wifiSecurity: F.choice("Wi-Fi security", "WPA", [
      ["WPA", "WPA/WPA2"],
      ["WEP", "WEP"],
      ["nopass", "Open network"],
    ]),
    wifiHidden: F.toggle("Hidden network", false),
    size: F.number("Size", DEFAULT_SIZE, {
      min: 128,
      max: 2048,
      step: 32,
      unit: "px",
    }),
    errorCorrection: F.choice("Error correction", "M", [
      ["L", "L · 7%"],
      ["M", "M · 15%"],
      ["Q", "Q · 25%"],
      ["H", "H · 30%"],
    ]),
  },
  presets: [
    {
      slug: "qr-generator",
      name: "QR Code Generator",
      description:
        "Turn a URL, text or Wi-Fi network into a deterministic SVG QR code with size and error correction controls.",
      category: "utilities",
      alsoIn: ["business", "social"],
      keywords: ["qr code generator", "qr code", "wifi qr", "url qr", "svg qr code"],
      legacySlugs: [],
      defaults: {
        mode: "url",
        text: DEFAULT_TEXT,
        url: DEFAULT_URL,
        wifiSsid: DEFAULT_SSID,
        wifiPassword: DEFAULT_WIFI_PASSWORD,
        wifiSecurity: "WPA",
        wifiHidden: false,
        size: DEFAULT_SIZE,
        errorCorrection: "M",
      },
      copy: {
        example: "https://liteutils.site → a 512 px SVG QR code",
        howTo: [
          "Choose text, a URL or a Wi-Fi network",
          "Fill in the content and, for Wi-Fi, the network security",
          "Download the SVG for print or the PNG from the result block",
        ],
        faq: [
          {
            q: "Can I download the SVG?",
            a: "Yes. The first result block has Download SVG and Download PNG actions. The SVG stays sharp at any print size, and the PNG is prepared in this tab without an upload.",
          },
          {
            q: "Does the Wi-Fi password leave my device?",
            a: "No. The Wi-Fi payload is built and encoded locally. The password is part of the QR image you choose to download, so treat the image as a secret while it exists.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const errorCorrection = options["errorCorrection"]?.toUpperCase()
    return {
      mode: isMode(options["mode"]) ? options["mode"] : "url",
      text: options["text"] ?? DEFAULT_TEXT,
      url: options["url"] ?? DEFAULT_URL,
      wifiSsid: options["wifiSsid"] ?? DEFAULT_SSID,
      wifiPassword: options["wifiPassword"] ?? DEFAULT_WIFI_PASSWORD,
      wifiSecurity: isSecurity(options["wifiSecurity"]) ? options["wifiSecurity"] : "WPA",
      wifiHidden: asBoolean(options["wifiHidden"], false),
      size: sizeOption(options["size"]),
      errorCorrection: isErrorCorrection(errorCorrection) ? errorCorrection : "M",
    }
  },
})
