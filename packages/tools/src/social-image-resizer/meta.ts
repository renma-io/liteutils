import { F, defineMeta } from "@liteutils/toolkit"

/** Images in, resized images out, so this is a job rather than a calculator. */
export const meta = defineMeta({
  id: "social-image-resizer",
  kind: "job",
  icon: "resize",
  fields: {
    platform: F.choice(
      "Platform size",
      "instagram-square",
      [
        ["instagram-square", "Instagram square · 1080 × 1080"],
        ["instagram-portrait", "Instagram portrait · 1080 × 1350"],
        ["instagram-story", "Instagram story · 1080 × 1920"],
        ["x-post", "X post · 1600 × 900"],
        ["linkedin-post", "LinkedIn post · 1200 × 627"],
        ["facebook-cover", "Facebook cover · 820 × 312"],
        ["custom", "Custom size"],
      ],
      { control: "select" },
    ),
    width: F.number("Width", 1080, {
      min: 16,
      max: 4096,
      step: 1,
      unit: "px",
      visibleWhen: { field: "platform", is: ["custom"] },
    }),
    height: F.number("Height", 1080, {
      min: 16,
      max: 4096,
      step: 1,
      unit: "px",
      visibleWhen: { field: "platform", is: ["custom"] },
    }),
    fit: F.choice(
      "Image fit",
      "cover",
      [
        ["cover", "Fill the frame"],
        ["contain", "Fit inside"],
      ],
      { control: "segmented" },
    ),
    background: F.color("Background", "#ffffff"),
    format: F.choice(
      "Format",
      "png",
      [
        ["png", "PNG"],
        ["jpeg", "JPEG"],
        ["webp", "WebP"],
      ],
      { control: "segmented" },
    ),
    quality: F.number("Quality", 90, {
      min: 10,
      max: 100,
      step: 1,
      unit: "%",
      visibleWhen: { field: "format", is: ["jpeg", "webp"] },
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: true,
    min: 1,
  },
  sample: "image",
  primaryAction: "Resize",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "social-image-resizer",
      name: "Social Image Resizer",
      description:
        "Resize one photo or a batch to a platform's feed, portrait, story or cover size in a single pass.",
      category: "social",
      keywords: [
        "social image resizer",
        "instagram size",
        "story size",
        "linkedin image size",
        "resize for social",
      ],
      copy: {
        example: "A photo → a 1080 × 1080 Instagram square, cropped from the centre",
        howTo: [
          "Drop one image or several; each is processed separately",
          "Pick the platform size, or Custom and enter the dimensions",
          "Press Resize, then download the images or the ZIP",
        ],
        faq: [
          {
            q: "Does cover crop my photo?",
            a: "Yes. Cover fills the whole frame and trims the overflow from the centre. Choose Fit inside when the whole image must remain visible, with the background filling the gaps.",
          },
          {
            q: "Are these the current platform sizes?",
            a: "They are common feed and story sizes, not a promise that a platform will never change its recommendation. Check the platform's current help page before a paid campaign.",
          },
          {
            q: "Can I resize several images at once?",
            a: "Yes. Drop multiple files, or use the stack entry point to run the same size over a folder. Every output keeps the source name with its dimensions appended.",
          },
        ],
      },
    },
  ],
})
