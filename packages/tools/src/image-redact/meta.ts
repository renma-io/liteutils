import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_NAME = "redacted.png"
const PIXEL_NAME = "pixelated.png"

/**
 * Redaction is an editor, not a one-shot batch: the visitor places boxes and
 * exports when the result looks right. The two inventory rows share one
 * workspace; the Pixelate preset locks the tool and starts from a square,
 * clearly visible block size.
 */
export const meta = defineMeta({
  id: "image-redact",
  kind: "workspace",
  icon: "shield",
  chain: false,
  fields: {
    tool: F.choice(
      "Effect",
      "blur",
      [
        ["blur", "Blur"],
        ["solid", "Solid fill"],
        ["pixelate", "Pixelate"],
      ],
      { control: "segmented" },
    ),
    blurRadius: F.number("Blur radius", 12, {
      min: 1,
      max: 80,
      step: 1,
      unit: "px",
      visibleWhen: { field: "tool", is: ["blur"] },
      hint: "Measured in image pixels, so a large photo needs a larger radius.",
    }),
    blockSize: F.number("Pixel block", 16, {
      min: 2,
      max: 96,
      step: 2,
      unit: "px",
      visibleWhen: { field: "tool", is: ["pixelate"] },
    }),
    solidColor: F.color("Fill colour", "#211D17", {
      visibleWhen: { field: "tool", is: ["solid"] },
      hint: "A completely opaque colour is the strongest redaction.",
    }),
    outputName: F.text("File name", DEFAULT_NAME, {
      hint: "The export is always a PNG; the source image is never changed.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  presets: [
    {
      slug: "image-redact",
      name: "Blur & Redact",
      description:
        "Draw blur, solid or pixelated boxes over private details and export a clean PNG without uploading the image.",
      category: "images",
      alsoIn: ["security"],
      keywords: [
        "blur image",
        "redact image",
        "hide private details",
        "censor photo",
        "pixelate face",
      ],
      defaults: { tool: "blur", blurRadius: 12, outputName: DEFAULT_NAME },
      copy: {
        example: "a name badge and a house number → two blur boxes on a new PNG",
        howTo: [
          "Drop a photo or screenshot",
          "Set the box position and size with the four sliders, then add the region",
          "Choose blur, a solid fill or pixelation and export a PNG",
        ],
        faq: [
          {
            q: "Is the redaction reversible?",
            a: "The exported PNG replaces the selected pixels; it does not merely cover them with a layer. Keep that PNG as the shareable copy. A later lossy edit, resize or JPEG export can soften the edge, so avoid re-encoding when the private detail matters.",
          },
          {
            q: "Which effect should I use?",
            a: "A solid fill is the strongest because it removes every trace. Pixelation can sometimes be attacked with pattern analysis on low-resolution blocks, and a blur can leave recognisable shapes. Use blur for a soft look and a solid fill when the detail must be gone.",
          },
          {
            q: "Where are my regions stored?",
            a: "Only in this browser tab while the page is open. They are not written to the URL, a server or the exported file's metadata. Reloading the page clears them.",
          },
        ],
      },
    },
    {
      slug: "image-pixelate",
      name: "Pixelate",
      description:
        "Pixelate a chosen area of a photo or screenshot with an adjustable block size and download it as PNG.",
      category: "images",
      keywords: [
        "pixelate image",
        "pixelate photo",
        "mosaic effect",
        "censor pixels",
        "blocky redaction",
      ],
      locked: { tool: "pixelate" },
      defaults: { blockSize: 16, outputName: PIXEL_NAME },
      copy: {
        example: "a licence plate → one 16 px pixelated block on a new PNG",
        howTo: [
          "Drop an image",
          "Size the box over the area to pixelate and add it",
          "Increase the block size until the detail is unreadable, then export",
        ],
        faq: [
          {
            q: "Is pixelation always safe for private data?",
            a: "No. Very small blocks can be reversed by comparing patterns, and a repeated logo or short number may still be recognisable. Use a larger block or the solid fill in Blur & Redact when the content must be impossible to recover.",
          },
          {
            q: "Can I pixelate more than one area?",
            a: "Yes. Add as many regions as the image needs; each one uses the same block size and effect. Remove a region from the list and add it again if you want to move it.",
          },
        ],
      },
    },
  ],
})
