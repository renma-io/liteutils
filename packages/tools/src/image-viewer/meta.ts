import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ZOOM = 100

/**
 * A display-only workspace. The browser reads the staged files locally and the
 * visitor pages through them; nothing is transformed, so there is deliberately
 * no batch and no file output. A viewer is an editor surface, not a one-shot
 * transform, which is why the inventory's `job` proposal becomes a workspace.
 */
export const meta = defineMeta({
  id: "image-viewer",
  kind: "workspace",
  icon: "eye",
  chain: false,
  fields: {
    startZoom: F.number("Starting zoom", DEFAULT_ZOOM, {
      min: 25,
      max: 400,
      step: 25,
      unit: "%",
      hint: "The image starts at this share of the panel width; zoom buttons adjust it live.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: true,
    min: 1,
    max: 50,
  },
  sample: "image",
  presets: [
    {
      slug: "image-viewer",
      name: "Image Viewer",
      description:
        "Open one or many images locally, page through them and zoom in without uploading a file.",
      category: "images",
      keywords: [
        "image viewer",
        "view images",
        "photo viewer",
        "local image browser",
        "image zoom",
      ],
      copy: {
        example: "six screenshots staged → page through them at 100% or zoom to 200%",
        howTo: [
          "Drop one or more images",
          "Use Previous and Next, or pick a thumbnail",
          "Zoom in on a detail, then reset when you are done",
        ],
        faq: [
          {
            q: "Is anything uploaded?",
            a: "No. The browser reads the selected files and draws them from local object URLs. There is no network request, no account and no server copy.",
          },
          {
            q: "Does it edit or save the image?",
            a: "No. This is a viewer with zoom and page navigation only. Use Image Cropper, Image Resizer or the other image tools when you need a new file.",
          },
          {
            q: "Which formats can it open?",
            a: "Any image the browser can decode: PNG, JPEG, WebP, AVIF, GIF, BMP and SVG. An unsupported file stays staged but shows a readable error instead of breaking the page.",
          },
        ],
      },
    },
  ],
})
