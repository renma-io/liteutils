import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen QR Reader. A staged image wins; with no image, the
 * payload field generates a test code in the browser. Scanning uses the same
 * 2048 px cap and jsQR options as the legacy page.
 */
export const meta = defineMeta({
  id: "qr-scanner",
  kind: "job",
  icon: "qr",
  fields: {
    payload: F.text("Test payload", "", {
      hint: "Used only when no image is staged. Generates a code and reads it back.",
    }),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"],
    multiple: false,
    min: 0,
    max: 1,
  },
  sample: "image",
  primaryAction: "Read code",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "qr-scanner",
      name: "QR Code Scanner",
      description: "Read a QR code from an image, or generate a payload and test that it scans back.",
      category: "utilities",
      alsoIn: ["images"],
      keywords: ["qr scanner", "scan qr code", "read qr", "qr reader", "decode qr"],
      copy: {
        example: "A menu QR photo → the linked URL",
        howTo: [
          "Drop a QR image, or type a payload to generate a test code",
          "Read the decoded text",
          "Use the generated test code to check a label before printing",
        ],
        faq: [
          {
            q: "Why does a photo fail to scan?",
            a: "The code needs to be sharp and mostly square to the frame. Crop closer and avoid glare; a generated test code proves the reader itself works.",
          },
          {
            q: "Is the image uploaded?",
            a: "No. The image is drawn into a local canvas and read by jsQR in this tab.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    payload: options["payload"] ?? "",
  }),
})
