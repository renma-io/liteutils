import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_GAP = 0
const DEFAULT_MARGIN = 0
const DEFAULT_BACKGROUND = "#FFFFFF"

/**
 * One compositor serves the three inventory rows. The general preset leaves
 * the direction switch visible; the screenshot presets lock it. Every image is
 * drawn at its original size, which is what a screenshot stitch needs.
 */
export const meta = defineMeta({
  id: "image-combine",
  kind: "job",
  icon: "layers",
  fields: {
    direction: F.choice(
      "Direction",
      "horizontal",
      [
        ["horizontal", "Side by side"],
        ["vertical", "Top to bottom"],
      ],
      { control: "segmented" },
    ),
    gap: F.number("Gap", DEFAULT_GAP, {
      min: 0,
      max: 100,
      step: 1,
      unit: "px",
      hint: "Space between neighbouring images.",
    }),
    margin: F.number("Outer margin", DEFAULT_MARGIN, {
      min: 0,
      max: 100,
      step: 1,
      unit: "px",
    }),
    align: F.choice(
      "Cross-axis alignment",
      "start",
      [
        ["start", "Start"],
        ["center", "Center"],
        ["end", "End"],
      ],
      { control: "segmented", hint: "Where a shorter image sits against the longest one." },
    ),
    background: F.color("Background", DEFAULT_BACKGROUND, {
      hint: "Shows through the gap and around images of different sizes.",
    }),
    outputName: F.text("Output name", "combined.png"),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: true,
    min: 2,
    max: 40,
  },
  sample: "image",
  primaryAction: "Combine",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-combine",
      name: "Image Combiner",
      description:
        "Combine two or more images side by side or stacked, with a background, gap and margin you control.",
      category: "images",
      keywords: [
        "image combiner",
        "combine images",
        "merge images",
        "side by side image",
        "image collage",
      ],
      defaults: {
        direction: "horizontal",
        gap: DEFAULT_GAP,
        margin: DEFAULT_MARGIN,
        align: "start",
        background: DEFAULT_BACKGROUND,
        outputName: "combined.png",
      },
      copy: {
        example: "Two 640 × 420 photos → one 1280 × 420 PNG",
        howTo: [
          "Drop two or more images; their order is the output order",
          "Pick side by side or top to bottom, then set the gap and background",
          "Combine, then download the PNG",
        ],
        faq: [
          {
            q: "Does it resize the images?",
            a: "No. Every image keeps its original pixels, which avoids soft screenshots and accidental upscaling. Use Image Resizer first when the inputs need a common width.",
          },
          {
            q: "What happens with different heights?",
            a: "The canvas uses the tallest image and the Cross-axis alignment option places shorter images at the start, centre or end of that space. The background fills the rest.",
          },
          {
            q: "Is there a limit?",
            a: "The browser canvas guard stops a result above 12,000 px on a side or 48 megapixels. Keep the count and the source sizes sane, or split the collage into two runs.",
          },
        ],
      },
    },
    {
      slug: "screenshot-stitch-horizontal",
      name: "Stitch Images (Side by Side)",
      description:
        "Stitch screenshots into one wide image, side by side, with an exact gap and uniform background.",
      category: "images",
      keywords: [
        "stitch screenshots",
        "side by side image",
        "join screenshots",
        "screenshot combiner",
        "horizontal stitch",
      ],
      locked: { direction: "horizontal" },
      defaults: {
        gap: 8,
        margin: 0,
        align: "start",
        background: "#FFFFFF",
        outputName: "stitched.png",
      },
      copy: {
        example: "Three browser windows → one wide 1920 × 1080 PNG",
        howTo: [
          "Drop the screenshots in reading order",
          "Set a gap and a background that matches the page",
          "Combine, then download the wide image",
        ],
        faq: [
          {
            q: "Can I match a dark theme?",
            a: "Yes. Set the background colour to the page's colour; it fills the gap and any space below shorter screenshots.",
          },
          {
            q: "Why are the windows different heights?",
            a: "Each screenshot keeps its own pixels. Alignment puts the tops, centres or bottoms on one line; crop the inputs if you need identical heights.",
          },
          {
            q: "Does the order matter?",
            a: "Yes. Files are placed left to right in the order shown on the file cards. Drag a card to reorder it before combining.",
          },
        ],
      },
    },
    {
      slug: "screenshot-stitch-vertical",
      name: "Stitch Screenshots (Vertical)",
      description:
        "Stack screenshots into one tall image, top to bottom, with a uniform gap and clean background.",
      category: "images",
      keywords: [
        "vertical screenshot stitch",
        "stack screenshots",
        "long screenshot",
        "join images vertically",
        "stitch images",
      ],
      locked: { direction: "vertical" },
      defaults: {
        gap: 8,
        margin: 0,
        align: "center",
        background: "#FFFFFF",
        outputName: "stitched.png",
      },
      copy: {
        example: "A page captured in four parts → one tall PNG",
        howTo: [
          "Drop the screenshots from top to bottom",
          "Choose a gap and background colour",
          "Combine, then download the tall image",
        ],
        faq: [
          {
            q: "Can I make a long page screenshot?",
            a: "Yes, if you already captured the page in sections. The stitcher does not scroll or capture a page itself; it joins the files you provide.",
          },
          {
            q: "Why is there a white strip beside a narrow image?",
            a: "The canvas is as wide as the widest screenshot. A narrower image is aligned by the Cross-axis alignment option and the background fills the remaining width.",
          },
          {
            q: "Which format is the output?",
            a: "PNG, so text and interface edges stay crisp. A JPEG would add ringing around sharp screenshot details.",
          },
        ],
      },
    },
  ],
})
