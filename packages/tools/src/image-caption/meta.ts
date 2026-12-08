import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLOR = "#FFFFFF"
const DEFAULT_BAND = "#000000"
const DEFAULT_OPACITY = 65
const DEFAULT_FONT_SIZE = 8
const DEFAULT_PADDING = 4
const POSITIONS = ["top", "center", "bottom"] as const

/**
 * One image-text job serves the three inventory rows. The presets lock a
 * layout: a caption band, free-placed text, or the classic top/bottom meme.
 * Canvas work runs on the main thread because the browser's 2D context is a
 * DOM API; the file never leaves the tab.
 */
export const meta = defineMeta({
  id: "image-caption",
  kind: "job",
  icon: "type",
  fields: {
    mode: F.choice("Mode", "caption", [
      ["caption", "Caption band"],
      ["text", "Free text"],
      ["meme", "Meme"],
    ]),
    text: F.text("Caption", "Your caption here", {
      multiline: true,
      maxLength: 300,
      visibleWhen: { field: "mode", is: ["caption", "text"] },
      hint: "Long lines wrap inside the image margins.",
    }),
    topText: F.text("Top text", "TOP TEXT", {
      maxLength: 80,
      visibleWhen: { field: "mode", is: ["meme"] },
    }),
    bottomText: F.text("Bottom text", "BOTTOM TEXT", {
      maxLength: 80,
      visibleWhen: { field: "mode", is: ["meme"] },
    }),
    position: F.choice(
      "Position",
      "bottom",
      [
        ["top", "Top"],
        ["center", "Center"],
        ["bottom", "Bottom"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["caption", "text"] } },
    ),
    band: F.toggle("Band behind the text", true, {
      visibleWhen: { field: "mode", is: ["caption", "text"] },
      hint: "A translucent bar keeps the text readable over busy photos.",
    }),
    bandColor: F.color("Band colour", DEFAULT_BAND, {
      alpha: true,
      visibleWhen: { field: "mode", is: ["caption", "text"] },
    }),
    opacity: F.number("Band opacity", DEFAULT_OPACITY, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["caption", "text"] },
    }),
    color: F.color("Text colour", DEFAULT_COLOR),
    fontSize: F.number("Text size", DEFAULT_FONT_SIZE, {
      min: 2,
      max: 20,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Percentage of the image height, so the same setting works on small and large photos.",
    }),
    uppercase: F.toggle("Uppercase", true, {
      visibleWhen: { field: "mode", is: ["meme"] },
    }),
    outline: F.toggle("Black outline", true, {
      visibleWhen: { field: "mode", is: ["meme"] },
      hint: "A thick outline keeps meme text readable on any photo.",
    }),
    padding: F.number("Margin", DEFAULT_PADDING, {
      min: 0,
      max: 15,
      step: 1,
      unit: "%",
      hint: "Percentage of the shorter side, kept clear on every edge.",
    }),
    outputName: F.text("Output name", "captioned.png"),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Add text",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "add-caption",
      name: "Add Caption to Image",
      description:
        "Put a readable caption band on a photo, with the position, colour and size you choose.",
      category: "images",
      alsoIn: ["social"],
      keywords: [
        "add caption to image",
        "caption photo",
        "text band on image",
        "photo caption",
        "image text overlay",
      ],
      locked: { mode: "caption" },
      defaults: {
        text: "Your caption here",
        position: "bottom",
        band: true,
        bandColor: DEFAULT_BAND,
        opacity: DEFAULT_OPACITY,
        color: DEFAULT_COLOR,
        fontSize: DEFAULT_FONT_SIZE,
        padding: DEFAULT_PADDING,
        outputName: "captioned.png",
      },
      copy: {
        example: "A holiday photo → the same photo with a white caption on a dark band",
        howTo: [
          "Drop the photo you want to caption",
          "Write the caption and choose a top, centre or bottom band",
          "Run, then download the new PNG",
        ],
        faq: [
          {
            q: "Does it cover the original photo?",
            a: "The output is a new PNG. The uploaded file is only read in this tab and is never changed or uploaded.",
          },
          {
            q: "Why is the text smaller than I expected?",
            a: "Text size is a percentage of the image height, so a small preview and a large photo keep the same proportions. Raise the percentage for a bolder caption.",
          },
          {
            q: "Can I caption several photos at once?",
            a: "Yes. Drop several files or a folder and use the stack prompt; each photo gets the same caption and placement.",
          },
        ],
      },
    },
    {
      slug: "add-text-to-image",
      name: "Add Text to Image",
      description:
        "Place custom text anywhere on a photo with a chosen colour, size and optional background band.",
      category: "images",
      keywords: [
        "add text to image",
        "text on photo",
        "write on image",
        "photo text editor",
        "overlay text",
      ],
      locked: { mode: "text" },
      defaults: {
        text: "Your text",
        position: "center",
        band: false,
        bandColor: DEFAULT_BAND,
        opacity: DEFAULT_OPACITY,
        color: DEFAULT_COLOR,
        fontSize: 10,
        padding: DEFAULT_PADDING,
        outputName: "text-image.png",
      },
      copy: {
        example: "A product photo → “New season” in white across the centre",
        howTo: [
          "Drop a photo",
          "Type the text and pick a position and colour",
          "Turn the band on when the photo is busy, then download the PNG",
        ],
        faq: [
          {
            q: "Can I put text in a corner?",
            a: "The centre, top and bottom positions are built in. Choose the closest one and keep the margins in mind; a corner placement is a future crop-and-place workflow, not a hidden option.",
          },
          {
            q: "Which fonts are used?",
            a: "The tool uses the system's bold sans-serif stack, so it works offline and needs no font download. The exact face follows the operating system.",
          },
          {
            q: "Is the text selectable in the PNG?",
            a: "No. The text is drawn into the pixels. Keep the original photo and this page's settings if you need to edit the wording later.",
          },
        ],
      },
    },
    {
      slug: "meme-generator",
      name: "Meme Generator",
      description:
        "Turn a photo into a meme with top and bottom text, a heavy outline and an uppercase style.",
      category: "images",
      alsoIn: ["social"],
      keywords: ["meme generator", "make a meme", "meme text", "top bottom text", "image macro"],
      locked: { mode: "meme" },
      defaults: {
        topText: "TOP TEXT",
        bottomText: "BOTTOM TEXT",
        uppercase: true,
        outline: true,
        color: DEFAULT_COLOR,
        fontSize: 10,
        padding: DEFAULT_PADDING,
        outputName: "meme.png",
      },
      copy: {
        example: "A surprised cat + “WHEN THE BUILD PASSES” → meme.png",
        howTo: [
          "Drop the image you want to use",
          "Write the top and bottom lines and keep the outline on for contrast",
          "Generate, then download the finished meme",
        ],
        faq: [
          {
            q: "Can I drag the text?",
            a: "No. This is a job with fixed top and bottom slots, so it can run in a stack over many images. Use Add Text to Image when you need a different placement.",
          },
          {
            q: "Why does the text wrap?",
            a: "Long lines are wrapped to the image width and the block is kept inside the margins. Short, punchy lines read best.",
          },
          {
            q: "Does the meme keep the photo's metadata?",
            a: "No. The output is a fresh PNG drawn from the pixels, so the original EXIF block is not copied. Remove Metadata can confirm a cleaned file before you post it.",
          },
        ],
      },
    },
  ],
})
