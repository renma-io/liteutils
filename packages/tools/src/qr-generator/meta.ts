import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TEXT = "Liteutils keeps this QR local."
const DEFAULT_URL = "https://liteutils.site"
const DEFAULT_SSID = "Liteutils"
const DEFAULT_WIFI_PASSWORD = "local-only"
const DEFAULT_VCARD_NAME = "Ada Lovelace"
const DEFAULT_VCARD_ORG = "Analytical Engines"
const DEFAULT_VCARD_PHONE = "+1 555 0100"
const DEFAULT_VCARD_EMAIL = "ada@example.com"
const DEFAULT_VCARD_URL = "https://example.com"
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

const isMode = (value: string | undefined): value is "text" | "url" | "wifi" | "vcard" =>
  value === "text" || value === "url" || value === "wifi" || value === "vcard"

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
      ["vcard", "Contact card"],
    ]),
    text: F.text("Text", DEFAULT_TEXT, {
      multiline: true,
      visibleWhen: { field: "mode", is: ["text"] },
      hint: "Used in text mode.",
    }),
    url: F.text("URL", DEFAULT_URL, {
      visibleWhen: { field: "mode", is: ["url"] },
      hint: "Used in URL mode.",
    }),
    wifiSsid: F.text("Wi-Fi name", DEFAULT_SSID, {
      visibleWhen: { field: "mode", is: ["wifi"] },
    }),
    wifiPassword: F.text("Wi-Fi password", DEFAULT_WIFI_PASSWORD, {
      visibleWhen: { field: "mode", is: ["wifi"] },
    }),
    wifiSecurity: F.choice(
      "Wi-Fi security",
      "WPA",
      [
        ["WPA", "WPA/WPA2"],
        ["WEP", "WEP"],
        ["nopass", "Open network"],
      ],
      { visibleWhen: { field: "mode", is: ["wifi"] } },
    ),
    wifiHidden: F.toggle("Hidden network", false, {
      visibleWhen: { field: "mode", is: ["wifi"] },
    }),
    vcardName: F.text("Full name", DEFAULT_VCARD_NAME, {
      visibleWhen: { field: "mode", is: ["vcard"] },
    }),
    vcardOrg: F.text("Organisation", DEFAULT_VCARD_ORG, {
      visibleWhen: { field: "mode", is: ["vcard"] },
    }),
    vcardPhone: F.text("Phone", DEFAULT_VCARD_PHONE, {
      visibleWhen: { field: "mode", is: ["vcard"] },
    }),
    vcardEmail: F.text("Email", DEFAULT_VCARD_EMAIL, {
      visibleWhen: { field: "mode", is: ["vcard"] },
    }),
    vcardUrl: F.text("Website", DEFAULT_VCARD_URL, {
      visibleWhen: { field: "mode", is: ["vcard"] },
    }),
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
    {
      slug: "vcard-qr",
      name: "Contact QR Code (vCard)",
      description:
        "Pack a name, organisation, phone, email and website into a scannable vCard QR code.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: ["vcard qr", "contact qr code", "digital business card", "phone contact qr"],
      locked: { mode: "vcard" },
      defaults: {
        vcardName: DEFAULT_VCARD_NAME,
        vcardOrg: DEFAULT_VCARD_ORG,
        vcardPhone: DEFAULT_VCARD_PHONE,
        vcardEmail: DEFAULT_VCARD_EMAIL,
        vcardUrl: DEFAULT_VCARD_URL,
        size: DEFAULT_SIZE,
        errorCorrection: "M",
      },
      copy: {
        example: "name, phone and email → a vCard a phone can add in one scan",
        howTo: [
          "Fill in the name and any contact details you want to share",
          "Download the SVG for print or the PNG for a screen",
          "Scan it with a phone to add the contact",
        ],
        faq: [
          {
            q: "What format is inside the QR code?",
            a: "A vCard 3.0 block with FN, ORG, TEL, EMAIL and URL fields. Most phone camera apps recognise it and offer to add the contact.",
          },
          {
            q: "Should I put a personal phone number in a QR code?",
            a: "Treat the image as public once you share it. The payload is readable by any scanner, so leave out details you would not print on a business card.",
          },
        ],
      },
    },
    {
      slug: "wifi-qr",
      name: "Wi-Fi QR Code",
      description:
        "Turn a Wi-Fi network name, password and security type into a QR code guests can scan.",
      category: "utilities",
      keywords: ["wifi qr code", "wi-fi qr", "share wifi password", "guest network qr"],
      locked: { mode: "wifi" },
      defaults: {
        wifiSsid: "Liteutils Guest",
        wifiPassword: DEFAULT_WIFI_PASSWORD,
        wifiSecurity: "WPA",
        wifiHidden: false,
        size: DEFAULT_SIZE,
        errorCorrection: "M",
      },
      copy: {
        example: "Liteutils Guest + WPA2 → a scannable Wi-Fi card",
        howTo: [
          "Enter the network name and password",
          "Choose the security type; use Open network when there is no password",
          "Download the SVG or PNG and let guests scan it",
        ],
        faq: [
          {
            q: "How do phones read a Wi-Fi QR code?",
            a: "The code contains the standard WIFI: payload with the SSID, security type and password. A phone camera offers to join the network after a scan.",
          },
          {
            q: "Is the password hidden?",
            a: "No. The password is part of the code, so anyone who can scan or decode the image can read it. Change the network password if the image is shared too widely.",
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
      vcardName: options["vcardName"] ?? DEFAULT_VCARD_NAME,
      vcardOrg: options["vcardOrg"] ?? DEFAULT_VCARD_ORG,
      vcardPhone: options["vcardPhone"] ?? DEFAULT_VCARD_PHONE,
      vcardEmail: options["vcardEmail"] ?? DEFAULT_VCARD_EMAIL,
      vcardUrl: options["vcardUrl"] ?? DEFAULT_VCARD_URL,
      size: sizeOption(options["size"]),
      errorCorrection: isErrorCorrection(errorCorrection) ? errorCorrection : "M",
    }
  },
})
