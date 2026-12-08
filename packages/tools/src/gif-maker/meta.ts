import { F, defineMeta } from "@liteutils/toolkit"

const OUTPUT_NAME = "animation.gif"

/**
 * One job serves the two inventory rows: the generic GIF Maker and the
 * Images-to-GIF page in the media category. Both take an ordered set of
 * images, hold one frame per image and write a single local GIF.
 */
export const meta = defineMeta({
  id: "gif-maker",
  kind: "job",
  icon: "film",
  fields: {
    width: F.number("Frame width", 640, {
      min: 32,
      max: 1280,
      step: 2,
      unit: "px",
      hint: "Every frame is drawn at this size, so a mixed set of images still makes one steady GIF.",
    }),
    height: F.number("Frame height", 480, {
      min: 32,
      max: 1280,
      step: 2,
      unit: "px",
    }),
    fit: F.choice(
      "Fit",
      "contain",
      [
        ["contain", "Fit inside"],
        ["cover", "Fill the frame"],
        ["stretch", "Stretch"],
      ],
      {
        control: "segmented",
        hint: "Fit inside pads the frame; fill crops the edges; stretch changes the aspect ratio.",
      },
    ),
    background: F.color("Padding colour", "#ffffff", {
      visibleWhen: { field: "fit", is: ["contain"] },
      hint: "Used for the empty space around images that do not fill the frame.",
    }),
    frameDuration: F.number("Seconds per frame", 0.5, {
      min: 0.05,
      max: 20,
      step: 0.05,
      unit: "s",
      hint: "GIF timing is stored in hundredths of a second, so very small values round.",
    }),
    maxColors: F.choice(
      "Palette",
      "256",
      [
        ["256", "256 colours"],
        ["128", "128 colours"],
        ["64", "64 colours"],
      ],
      { control: "segmented", hint: "Fewer colours make a smaller file with flatter gradients." },
    ),
    loop: F.toggle("Loop forever", true, {
      hint: "Turn this off when the GIF should play once.",
    }),
    outputName: F.text("File name", OUTPUT_NAME, {
      hint: "The original images are never changed.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: true,
    min: 1,
    max: 200,
  },
  sample: "image",
  primaryAction: "Make GIF",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "gif-maker",
      name: "GIF Maker",
      description:
        "Turn an ordered set of images into one looping GIF with a fixed frame size, delay and palette.",
      category: "images",
      alsoIn: ["media"],
      keywords: ["gif maker", "images to gif", "animated gif", "make a gif", "gif from photos"],
      copy: {
        example: "six product shots → one 640 × 480 GIF playing each shot for half a second",
        howTo: [
          "Drop the images in the order they should appear",
          "Set the frame size, fit and time per frame",
          "Make the GIF, then download the single file",
        ],
        faq: [
          {
            q: "What order do the images use?",
            a: "The order shown in the staged file list. Drag the file cards to reorder them before pressing Make GIF; the first card becomes the first frame.",
          },
          {
            q: "Why did the colours change?",
            a: "GIF stores at most 256 colours per frame. The encoder builds a palette for each frame, so smooth photographic gradients can band. Fewer palette entries make the file smaller but the banding stronger.",
          },
          {
            q: "Can I use a transparent PNG?",
            a: "The frame is first drawn onto the chosen padding colour and then encoded as opaque RGB. Transparent GIF output is not produced by this job, which keeps the result predictable in every viewer.",
          },
        ],
      },
    },
    {
      slug: "gif-maker-media",
      name: "Images to GIF",
      description:
        "Combine a set of still images into a shareable animated GIF, with control over timing and size.",
      category: "media",
      keywords: [
        "images to gif",
        "photo gif",
        "make gif from pictures",
        "animated images",
        "picture slideshow gif",
      ],
      defaults: {
        width: 480,
        height: 480,
        fit: "contain",
        frameDuration: 1,
        outputName: "slideshow.gif",
      },
      copy: {
        example: "four square photos → one 480 × 480 slideshow GIF at one second per photo",
        howTo: [
          "Choose the images in slideshow order",
          "Pick a square or landscape frame and the hold time",
          "Create the GIF and download it",
        ],
        faq: [
          {
            q: "Does this add music or a video track?",
            a: "No. GIF has no audio. This job writes an image sequence only; use the video tools when a soundtrack matters.",
          },
          {
            q: "Can mixed portrait and landscape photos work together?",
            a: "Yes. The frame size is fixed, and Fit inside pads each photo with the chosen colour. Fill the frame crops instead, and Stretch keeps none of the original proportions.",
          },
          {
            q: "How large can the file be?",
            a: "The job caps the frame at 1280 px per side and refuses an animation over 200 frames. The palette and frame size are the two strongest controls on the final byte size.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const number = (value: string | undefined, fallback: number): number => {
      if (value === undefined) return fallback
      const parsed = Number.parseFloat(value)
      return Number.isFinite(parsed) ? parsed : fallback
    }
    return {
      width: number(options["width"], 640),
      height: number(options["height"], 480),
      fit: options["fit"] === "cover" || options["fit"] === "stretch" ? options["fit"] : "contain",
      background: options["background"] ?? "#ffffff",
      frameDuration: number(options["delay"], 0.5),
      maxColors:
        options["colors"] === "128" || options["colors"] === "64" ? options["colors"] : "256",
      loop: options["loop"] !== "false",
      outputName: options["outputName"] ?? OUTPUT_NAME,
    }
  },
})
