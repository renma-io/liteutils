import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A profile picture is an image in and an image out, so it is a job. The
 * visitor picks a shape and a size rather than dragging a crop box, which is
 * why it is not a workspace.
 */
export const meta = defineMeta({
  id: "profile-picture-maker",
  kind: "job",
  icon: "image",
  fields: {
    shape: F.choice(
      "Shape",
      "circle",
      [
        ["circle", "Circle"],
        ["rounded", "Rounded square"],
        ["square", "Square"],
      ],
      { control: "segmented" },
    ),
    cornerRadius: F.number("Corner radius", 48, {
      min: 0,
      max: 512,
      step: 1,
      unit: "px",
      visibleWhen: { field: "shape", is: ["rounded"] },
    }),
    size: F.number("Output size", 512, { min: 64, max: 2048, step: 1, unit: "px" }),
    fit: F.choice(
      "Photo fit",
      "cover",
      [
        ["cover", "Fill the frame"],
        ["contain", "Fit inside"],
      ],
      { control: "segmented" },
    ),
    background: F.color("Background", "#ffffff"),
    borderWidth: F.number("Border width", 0, { min: 0, max: 64, step: 1, unit: "px" }),
    borderColor: F.color("Border colour", "#111827"),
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
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Make",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "profile-picture-maker",
      name: "Profile Picture Maker",
      description:
        "Crop one photo into a circular or rounded profile picture with a background, border and PNG or WebP output.",
      category: "social",
      keywords: [
        "profile picture maker",
        "circle crop",
        "avatar maker",
        "round profile photo",
        "social avatar",
      ],
      copy: {
        example: "A portrait → a 512 × 512 circular avatar with a white background",
        howTo: [
          "Drop one photo, or use the sample",
          "Pick the shape, size, fit, background and border",
          "Press Make, then download the PNG, JPEG or WebP",
        ],
        faq: [
          {
            q: "Does it find a face automatically?",
            a: "No. The photo is centred in the square and cropped by the chosen fit, which is predictable and works for logos and objects too. Use the image cropper first if the subject is off-centre.",
          },
          {
            q: "Why is the background visible around a circle?",
            a: "A PNG avatar is still a square file with transparent or coloured corners. The background fills those corners so the result looks right on sites that show the full square.",
          },
          {
            q: "Which format should I use?",
            a: "PNG keeps hard edges and transparency-friendly corners. JPEG is smaller for photos but has no transparency, and WebP is usually smaller than both in modern browsers.",
          },
        ],
      },
    },
  ],
})
