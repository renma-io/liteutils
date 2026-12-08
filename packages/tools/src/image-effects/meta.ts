import { F, defineMeta } from "@liteutils/toolkit"

/**
 * One implementation serves twenty inventory pages. The `effect` value is the
 * only locked field on the narrow presets; every other control stays visible
 * only when the chosen effect reads it.
 */

const EFFECT_OPTIONS = [
  ["blur", "Blur"],
  ["colorize", "Colorize"],
  ["duotone", "Duotone"],
  ["edges", "Edge detection"],
  ["emboss", "Emboss"],
  ["grain", "Film grain"],
  ["gamma", "Gamma correction"],
  ["grayscale", "Grayscale"],
  ["halftone", "Halftone"],
  ["hue-saturation", "Hue and saturation"],
  ["invert", "Invert colours"],
  ["sketch", "Pencil sketch"],
  ["pixelate", "Pixelate"],
  ["posterize", "Posterize"],
  ["sepia", "Sepia"],
  ["sharpen", "Sharpen"],
  ["solarize", "Solarize"],
  ["threshold", "Black and white"],
  ["vignette", "Vignette"],
] as const

export type EffectName = (typeof EFFECT_OPTIONS)[number][0]

const AMOUNT_EFFECTS = [
  "colorize",
  "edges",
  "emboss",
  "grain",
  "grayscale",
  "invert",
  "sketch",
  "sepia",
  "sharpen",
  "vignette",
] as const satisfies ReadonlyArray<EffectName>

const HUE_EFFECTS = ["hue-saturation"] as const satisfies ReadonlyArray<EffectName>

/**
 * The frozen inventory presets, in slug order. Names are the inventory names;
 * `locked.effect` is the inventory `jk_preset` value and nothing else is
 * locked. The mixed Image Effects page locks nothing, so the selector shows.
 */
export const meta = defineMeta({
  id: "image-effects",
  kind: "job",
  icon: "sparkles",
  fields: {
    effect: F.choice("Effect", "blur", EFFECT_OPTIONS, {
      hint: "Pick one effect, then tune the controls that apply to it.",
    }),
    amount: F.number("Strength", 100, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "effect", is: AMOUNT_EFFECTS },
      hint: "Zero leaves the image unchanged; 100 applies the full effect.",
    }),
    radius: F.number("Blur radius", 6, {
      min: 0,
      max: 50,
      step: 1,
      unit: "px",
      visibleWhen: { field: "effect", is: ["blur"] },
      hint: "A wider radius hides more detail and takes longer on large photos.",
    }),
    gamma: F.number("Gamma", 1.8, {
      min: 0.2,
      max: 3,
      step: 0.1,
      visibleWhen: { field: "effect", is: ["gamma"] },
      hint: "Above 1 brightens the midtones; below 1 deepens them.",
    }),
    hue: F.number("Hue shift", 30, {
      min: -180,
      max: 180,
      step: 1,
      unit: "°",
      control: "slider",
      visibleWhen: { field: "effect", is: HUE_EFFECTS },
    }),
    saturation: F.number("Saturation", 100, {
      min: 0,
      max: 200,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "effect", is: HUE_EFFECTS },
      hint: "Set it to zero for a greyscale result at the shifted hue.",
    }),
    levels: F.number("Levels", 5, {
      min: 2,
      max: 16,
      step: 1,
      visibleWhen: { field: "effect", is: ["posterize"] },
      hint: "Fewer levels give flatter bands and a stronger screen-print look.",
    }),
    threshold: F.number("Threshold", 128, {
      min: 0,
      max: 255,
      step: 1,
      visibleWhen: { field: "effect", is: ["solarize", "threshold"] },
      hint: "Pixels above this brightness are inverted or turned white.",
    }),
    blockSize: F.number("Block size", 10, {
      min: 2,
      max: 64,
      step: 1,
      unit: "px",
      visibleWhen: { field: "effect", is: ["pixelate"] },
    }),
    dotSize: F.number("Dot spacing", 6, {
      min: 2,
      max: 32,
      step: 1,
      unit: "px",
      visibleWhen: { field: "effect", is: ["halftone"] },
    }),
    angle: F.number("Screen angle", 45, {
      min: -90,
      max: 90,
      step: 1,
      unit: "°",
      control: "slider",
      visibleWhen: { field: "effect", is: ["halftone"] },
    }),
    tint: F.color("Tint", "#E07A5F", {
      visibleWhen: { field: "effect", is: ["colorize"] },
      hint: "Highlights take the tint; shadows stay dark.",
    }),
    darkColor: F.color("Shadow colour", "#1D2B53", {
      visibleWhen: { field: "effect", is: ["duotone"] },
    }),
    lightColor: F.color("Highlight colour", "#F2C14E", {
      visibleWhen: { field: "effect", is: ["duotone"] },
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
  primaryAction: "Apply effect",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "blur-image",
      name: "Blur Image",
      description:
        "Soften a photo with a smooth blur and set the radius from a light haze to a heavy wash.",
      category: "images",
      keywords: ["blur image", "soften photo", "gaussian blur", "background blur", "motion haze"],
      defaults: { radius: 6 },
      locked: { effect: "blur" },
      copy: {
        example: "portrait.jpg at 6 px → a soft, background-ready PNG",
        howTo: [
          "Drop the image you want to soften",
          "Set the blur radius in pixels",
          "Apply, then download the PNG",
        ],
        faq: [
          {
            q: "Can I blur only part of a photo?",
            a: "This tool blurs the whole frame. Crop the area you want first, then combine the two versions in another editor.",
          },
          {
            q: "Does blurring change the dimensions?",
            a: "No. The width and height stay the same; only the pixels and the file size change.",
          },
        ],
      },
    },
    {
      slug: "colorize-image",
      name: "Colorize Image",
      description:
        "Tint a photo with one colour while keeping its original light, shadow and detail.",
      category: "images",
      keywords: ["colorize image", "photo tint", "colour wash", "monochrome tint", "add colour"],
      defaults: { amount: 65 },
      locked: { effect: "colorize" },
      copy: {
        example: "a greyscale portrait with a coral tint at 65%",
        howTo: [
          "Drop a photo or a greyscale scan",
          "Choose a tint and how strongly it should show",
          "Apply, then download the colourised PNG",
        ],
        faq: [
          {
            q: "Does colorizing flatten the detail?",
            a: "No. The tint follows the original brightness, so texture and shading stay visible underneath.",
          },
          {
            q: "Can I keep some of the original colour?",
            a: "Yes. Lower the strength to blend the tint with the colours already in the photo.",
          },
        ],
      },
    },
    {
      slug: "duotone-generator",
      name: "Duotone Effect",
      description: "Map dark and light tones onto two colours for a bold duotone poster or cover.",
      category: "images",
      keywords: ["duotone effect", "two colour image", "duotone poster", "spot colour photo"],
      defaults: { darkColor: "#1D2B53", lightColor: "#F2C14E" },
      locked: { effect: "duotone" },
      copy: {
        example: "navy shadows and gold highlights on a portrait",
        howTo: [
          "Drop the photo you want to recolour",
          "Pick a shadow colour and a highlight colour",
          "Apply, then download the duotone PNG",
        ],
        faq: [
          {
            q: "Can I use any two colours?",
            a: "Yes. Choose any hex colours; midtones blend smoothly between them.",
          },
          {
            q: "Does the duotone keep transparency?",
            a: "Yes. Transparent pixels stay transparent and the export is a PNG.",
          },
        ],
      },
    },
    {
      slug: "edge-detection",
      name: "Edge Detection",
      description:
        "Find the outlines in a photo with a Sobel edge pass and a strength you control.",
      category: "images",
      keywords: ["edge detection", "image outlines", "sobel filter", "contour photo", "line art"],
      defaults: { amount: 80 },
      locked: { effect: "edges" },
      copy: {
        example: "a building photo → white paper with dark outlines",
        howTo: [
          "Drop a photo with clear shapes or texture",
          "Raise the strength until the outlines read cleanly",
          "Apply, then download the edge PNG",
        ],
        faq: [
          {
            q: "Why is the result mostly white?",
            a: "Flat areas have no edge, so they stay white. Increase the strength or use a photo with more contrast.",
          },
          {
            q: "Is the output in colour?",
            a: "No. Edges are measured from brightness, so the export is a greyscale line image.",
          },
        ],
      },
    },
    {
      slug: "emboss-image",
      name: "Emboss Effect",
      description: "Turn a flat photo into raised grey relief with a classic emboss filter.",
      category: "images",
      keywords: ["emboss image", "emboss filter", "relief photo", "raised texture", "3d effect"],
      defaults: { amount: 80 },
      locked: { effect: "emboss" },
      copy: {
        example: "a coin photo → a raised grey relief",
        howTo: [
          "Drop a photo with strong texture",
          "Set the strength to control the depth",
          "Apply, then download the embossed PNG",
        ],
        faq: [
          {
            q: "Why is the result grey?",
            a: "Embossing compares neighbouring brightness values, so colour is removed and the relief is shown in grey.",
          },
          {
            q: "Which photos emboss best?",
            a: "Textured subjects such as coins, wood, stone and fabric show more depth than smooth surfaces.",
          },
        ],
      },
    },
    {
      slug: "film-grain",
      name: "Film Grain",
      description: "Add repeatable monochrome grain to a photo at a strength that suits the scene.",
      category: "images",
      keywords: ["film grain", "add grain", "photo noise", "analog texture", "grain overlay"],
      defaults: { amount: 22 },
      locked: { effect: "grain" },
      copy: {
        example: "a clean portrait at 22% → a gentle analogue texture",
        howTo: [
          "Drop the photo you want to texture",
          "Raise the strength until the grain matches the scene",
          "Apply, then download the grainy PNG",
        ],
        faq: [
          {
            q: "Is the grain different each run?",
            a: "No. The generator uses a fixed seed, so the same image and strength always produce the same grain.",
          },
          {
            q: "Does grain affect transparency?",
            a: "No. Only the colour channels change; the alpha channel is left alone.",
          },
        ],
      },
    },
    {
      slug: "gamma-correction",
      name: "Gamma Correction",
      description: "Lift or deepen the midtones of an image with a precise gamma curve.",
      category: "images",
      keywords: ["gamma correction", "midtones", "brightness curve", "gamma adjust", "exposure"],
      defaults: { gamma: 1.8 },
      locked: { effect: "gamma" },
      copy: {
        example: "a dim interior at gamma 1.8 → brighter midtones",
        howTo: [
          "Drop a photo that is too dark or too bright",
          "Move gamma above 1 to brighten or below 1 to darken",
          "Apply, then download the corrected PNG",
        ],
        faq: [
          {
            q: "How is gamma different from brightness?",
            a: "Brightness shifts every tone equally; gamma bends the curve, so midtones move while black and white stay put.",
          },
          {
            q: "Does gamma correction clip the image?",
            a: "The ends stay at black and white. Only the tones in between are redistributed.",
          },
        ],
      },
    },
    {
      slug: "grayscale-image",
      name: "Grayscale Image",
      description:
        "Turn a colour photo into a clean greyscale image, with a mix slider for a softer wash.",
      category: "images",
      keywords: ["grayscale image", "black and white photo", "desaturate", "greyscale converter"],
      defaults: { amount: 100 },
      locked: { effect: "grayscale" },
      copy: {
        example: "a colour landscape at 100% → a neutral greyscale PNG",
        howTo: [
          "Drop the colour image",
          "Keep the strength at 100 for full greyscale, or lower it for a partial mix",
          "Apply, then download the PNG",
        ],
        faq: [
          {
            q: "How is greyscale calculated?",
            a: "The tool weights red, green and blue by how the eye perceives them, so greens read brighter than blues.",
          },
          {
            q: "Can I get a tinted black and white?",
            a: "Run this result through the Sepia filter, or lower the strength to keep some original colour.",
          },
        ],
      },
    },
    {
      slug: "halftone-generator",
      name: "Halftone Generator",
      description:
        "Rebuild a photo from dots at a chosen spacing and screen angle for a print look.",
      category: "images",
      keywords: [
        "halftone generator",
        "dot screen",
        "print dots",
        "comic texture",
        "halftone pattern",
      ],
      defaults: { dotSize: 6, angle: 45 },
      locked: { effect: "halftone" },
      copy: {
        example: "a portrait at 6 px dots and 45° → a newsprint screen",
        howTo: [
          "Drop a photo with clear light and dark areas",
          "Set the dot spacing and screen angle",
          "Apply, then download the halftone PNG",
        ],
        faq: [
          {
            q: "Why are there only black and white dots?",
            a: "Halftone simulates tone with dot size, so the output is a one-colour screen rather than a colour photo.",
          },
          {
            q: "What angle should I use?",
            a: "45° is the classic choice for a single screen. Try 15° or 75° to avoid a distracting grid.",
          },
        ],
      },
    },
    {
      slug: "hue-shift",
      name: "Hue Shift",
      description:
        "Rotate every hue and tune saturation in one pass, then download the recoloured image.",
      category: "images",
      keywords: [
        "hue shift",
        "change colours",
        "hue rotate",
        "saturation adjust",
        "recolour photo",
      ],
      defaults: { hue: 30, saturation: 110 },
      locked: { effect: "hue-saturation" },
      copy: {
        example: "a red jacket at +30° → an orange jacket, same shading",
        howTo: [
          "Drop the image you want to recolour",
          "Turn the hue wheel and adjust saturation",
          "Apply, then download the recoloured PNG",
        ],
        faq: [
          {
            q: "Does hue shift change skin tones too?",
            a: "Yes. Every hue rotates together. Use a smaller shift or edit a masked layer when only one object should change.",
          },
          {
            q: "What does 0% saturation do?",
            a: "It removes colour while keeping the shifted hue values neutral, giving a greyscale result.",
          },
        ],
      },
    },
    {
      slug: "image-effects",
      name: "Image Effects",
      description:
        "Apply blur, duotone, sketch, grain and more to one image, then download the PNG.",
      category: "images",
      keywords: [
        "image effects",
        "photo filters",
        "picture effects",
        "image editor",
        "photo effects",
      ],
      copy: {
        example: "one photo → a blurred, duotone or sketched PNG",
        howTo: [
          "Drop a photo",
          "Pick an effect and tune the controls that appear",
          "Apply, then download the PNG",
        ],
        faq: [
          {
            q: "Which effect should I start with?",
            a: "Blur and grayscale are the gentlest. Duotone and halftone make the biggest visual change.",
          },
          {
            q: "Can I combine two effects?",
            a: "Run the result back through the tool, or chain the presets in a recipe to apply them in order.",
          },
        ],
      },
    },
    {
      slug: "image-filters",
      name: "Image Filters",
      description:
        "Pick from nineteen photo filters, tune the strength and export the result as a PNG.",
      category: "images",
      keywords: [
        "image filters",
        "photo filters",
        "filter photo",
        "apply filter",
        "picture filter",
      ],
      copy: {
        example: "a colour portrait → a greyscale or sepia PNG",
        howTo: [
          "Drop a photo",
          "Choose a filter from the selector and tune the controls that appear",
          "Apply, then download the filtered PNG",
        ],
        faq: [
          {
            q: "How is this different from Image Effects?",
            a: "The Image Effects page starts with the same selector; this page is the filter picker preset. They share one implementation and produce the same PNG output.",
          },
          {
            q: "Can I stack filters?",
            a: "Apply one, download the PNG, then drop it back in for another pass. A recipe can chain the same preset when you repeat a look across many photos.",
          },
        ],
      },
    },
    {
      slug: "invert-image",
      name: "Invert Colors",
      description:
        "Flip every channel to its opposite, fully or partly, for a negative or a muted wash.",
      category: "images",
      keywords: ["invert colors", "negative image", "colour negative", "invert photo"],
      defaults: { amount: 100 },
      locked: { effect: "invert" },
      copy: {
        example: "a black sky at 100% → a white sky with opposite colours",
        howTo: [
          "Drop an image",
          "Keep the strength at 100 for a true negative, or lower it for a softer look",
          "Apply, then download the inverted PNG",
        ],
        faq: [
          {
            q: "Does inverting make a printable negative?",
            a: "It reverses the colours for screen use. A darkroom negative also needs the correct film curve and density.",
          },
          {
            q: "Is transparency inverted?",
            a: "No. Alpha values are untouched; only red, green and blue are flipped.",
          },
        ],
      },
    },
    {
      slug: "photo-to-sketch",
      name: "Photo to Pencil Sketch",
      description:
        "Turn a photo into a pencil-style drawing with soft shading and a light paper base.",
      category: "images",
      keywords: [
        "photo to sketch",
        "pencil drawing",
        "sketch filter",
        "line drawing",
        "drawing effect",
      ],
      defaults: { amount: 80 },
      locked: { effect: "sketch" },
      copy: {
        example: "a portrait photo at 80% → a light pencil study",
        howTo: [
          "Drop a photo with a clear subject",
          "Adjust the strength for lighter or darker pencil work",
          "Apply, then download the sketch PNG",
        ],
        faq: [
          {
            q: "Can I colour the sketch afterwards?",
            a: "Yes. The export is a PNG, so you can paint over it in any editor while the pencil lines stay visible.",
          },
          {
            q: "Why do some photos make better sketches?",
            a: "Strong shapes and simple backgrounds give cleaner lines; busy scenes produce a denser texture.",
          },
        ],
      },
    },
    {
      slug: "pixel-art-maker",
      name: "Pixelate Image",
      description:
        "Break a photo into square blocks for pixel art, censorship or a low-resolution look.",
      category: "images",
      keywords: [
        "pixelate image",
        "pixel art maker",
        "mosaic photo",
        "blocky image",
        "pixel filter",
      ],
      defaults: { blockSize: 10 },
      locked: { effect: "pixelate" },
      copy: {
        example: "a 640 px photo at 10 px blocks → a mosaic portrait",
        howTo: [
          "Drop an image",
          "Choose the block size in pixels",
          "Apply, then download the pixelated PNG",
        ],
        faq: [
          {
            q: "Can I undo pixelation later?",
            a: "No. The detail is averaged away, so keep the original if you may want it back.",
          },
          {
            q: "Is the pixel grid square?",
            a: "Yes. Every block is a square in image pixels, and edge blocks keep the remaining partial size.",
          },
        ],
      },
    },
    {
      slug: "posterize-image",
      name: "Posterize Image",
      description: "Reduce a photo to a small set of flat colour levels for a screen-print look.",
      category: "images",
      keywords: [
        "posterize image",
        "colour levels",
        "screen print effect",
        "flat colours",
        "banding",
      ],
      defaults: { levels: 5 },
      locked: { effect: "posterize" },
      copy: {
        example: "a photo at 5 levels → flat bands like a screen print",
        howTo: [
          "Drop a colourful photo",
          "Choose how many levels each channel keeps",
          "Apply, then download the posterized PNG",
        ],
        faq: [
          {
            q: "What does the Levels number mean?",
            a: "Each colour channel is squeezed into that many evenly spaced values. Two levels gives very hard bands.",
          },
          {
            q: "Does posterizing reduce file size?",
            a: "Flat areas compress well, but the PNG still stores the full pixel grid, so the saving varies.",
          },
        ],
      },
    },
    {
      slug: "sepia-filter",
      name: "Sepia Filter",
      description: "Give a photo a warm brown sepia tone at full strength or as a gentle mix.",
      category: "images",
      keywords: ["sepia filter", "sepia tone", "vintage photo", "brown photo", "old photo effect"],
      defaults: { amount: 100 },
      locked: { effect: "sepia" },
      copy: {
        example: "a colour portrait at 100% → a warm brown print",
        howTo: [
          "Drop the photo",
          "Keep the strength high for an old print look, or lower it for a hint of warmth",
          "Apply, then download the sepia PNG",
        ],
        faq: [
          {
            q: "Does sepia work on a black and white photo?",
            a: "Yes. It is the classic use: the brown tone adds age without needing any original colour.",
          },
          {
            q: "Can I make the tone lighter?",
            a: "Lower the strength. The original colours blend back in, so the brown becomes subtler.",
          },
        ],
      },
    },
    {
      slug: "sharpen-image",
      name: "Sharpen Image",
      description:
        "Bring back crisp edges with an unsharp mask you can dial from subtle to strong.",
      category: "images",
      keywords: [
        "sharpen image",
        "unsharp mask",
        "crisp photo",
        "edge sharpening",
        "photo clarity",
      ],
      defaults: { amount: 60 },
      locked: { effect: "sharpen" },
      copy: {
        example: "a soft scan at 60% → crisper text and edges",
        howTo: [
          "Drop a soft or slightly blurry image",
          "Raise the strength in small steps",
          "Apply, then download the sharper PNG",
        ],
        faq: [
          {
            q: "Will sharpening fix a badly blurred photo?",
            a: "It adds local contrast around edges, so mild softness improves. Heavy motion blur needs a different repair.",
          },
          {
            q: "Why do halos appear at high strength?",
            a: "Strong unsharp masking over-brightens the pixels beside dark edges. Lower the strength to keep them clean.",
          },
        ],
      },
    },
    {
      slug: "solarize-image",
      name: "Solarize",
      description: "Invert only the bright parts of a photo for a surreal solarised poster effect.",
      category: "images",
      keywords: [
        "solarize image",
        "solarisation",
        "invert highlights",
        "surreal photo",
        "poster effect",
      ],
      defaults: { threshold: 128 },
      locked: { effect: "solarize" },
      copy: {
        example: "a bright sky at threshold 128 → dark inverted highlights",
        howTo: [
          "Drop a high-contrast photo",
          "Move the threshold to choose which tones flip",
          "Apply, then download the solarised PNG",
        ],
        faq: [
          {
            q: "How is solarizing different from inverting?",
            a: "Invert flips every tone. Solarize flips only values above the threshold, so shadows keep their colour.",
          },
          {
            q: "Should I use a colour or black and white photo?",
            a: "Both work. Colour photos get odd hue swaps; greyscale photos show the tonal break more clearly.",
          },
        ],
      },
    },
    {
      slug: "threshold-image",
      name: "Black & White Threshold",
      description: "Split a photo into pure black and white at a brightness threshold you choose.",
      category: "images",
      keywords: [
        "threshold image",
        "black and white threshold",
        "binary image",
        "high contrast",
        "stencil",
      ],
      defaults: { threshold: 128 },
      locked: { effect: "threshold" },
      copy: {
        example: "a scan at threshold 128 → pure black text on white",
        howTo: [
          "Drop a photo, scan or drawing",
          "Move the threshold until the right shapes separate",
          "Apply, then download the two-tone PNG",
        ],
        faq: [
          {
            q: "Can I use this to make a stencil?",
            a: "Yes. Pick a threshold that keeps the silhouette solid, then print the black areas at full size.",
          },
          {
            q: "Why does a grey photo turn completely black?",
            a: "The threshold decides where the split falls. Raise it if dark areas are swallowing the subject.",
          },
        ],
      },
    },
    {
      slug: "vignette-effect",
      name: "Vignette",
      description: "Darken the corners of a photo to pull the eye toward the middle.",
      category: "images",
      keywords: [
        "vignette effect",
        "dark corners",
        "photo vignette",
        "focus frame",
        "edge darkening",
      ],
      defaults: { amount: 55 },
      locked: { effect: "vignette" },
      copy: {
        example: "a portrait at 55% → a soft dark frame around the face",
        howTo: [
          "Drop a photo",
          "Set how dark the corners should become",
          "Apply, then download the vignetted PNG",
        ],
        faq: [
          {
            q: "Does the vignette crop the photo?",
            a: "No. It darkens pixels toward the corners and leaves the dimensions untouched.",
          },
          {
            q: "Can I brighten the corners instead?",
            a: "This tool only darkens. For a light vignette, lower the strength and blend it in another editor.",
          },
        ],
      },
    },
  ],
})
