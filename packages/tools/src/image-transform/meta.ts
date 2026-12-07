import { F, defineMeta } from "@liteutils/toolkit"

/**
 * One main-thread job serves the seven inventory image-transform pages. The
 * general `image-transform` page keeps the operation selector editable; each
 * narrow preset locks its operation and, where the inventory names one, its
 * shape or flip direction. PNG is the only output so alpha survives every
 * crop, rotation and corner mask.
 */
export const meta = defineMeta({
  id: "image-transform",
  kind: "job",
  icon: "crop",
  fields: {
    operation: F.choice(
      "Operation",
      "rotate",
      [
        ["crop", "Crop to ratio"],
        ["rotate", "Rotate & flip"],
        ["frame", "Border & frame"],
        ["round", "Rounded corners"],
      ],
      {
        control: "select",
        hint: "The general Image Transform page lets you switch operation; the narrow presets lock their own.",
      },
    ),
    ratio: F.text("Crop ratio", "1:1", {
      placeholder: "4:3",
      visibleWhen: { field: "operation", is: ["crop"] },
      hint: "Width:height with a colon, such as 1:1, 4:3 or 16:9. A circle crop always takes a square.",
    }),
    cropShape: F.choice(
      "Crop shape",
      "rectangle",
      [
        ["rectangle", "Rectangle"],
        ["circle", "Circle"],
      ],
      {
        control: "segmented",
        visibleWhen: { field: "operation", is: ["crop"] },
      },
    ),
    cropX: F.number("Horizontal offset", 50, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "operation", is: ["crop"] },
      hint: "0% keeps the left edge, 100% keeps the right edge and 50% centres the crop.",
    }),
    cropY: F.number("Vertical offset", 50, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "operation", is: ["crop"] },
      hint: "0% keeps the top edge, 100% keeps the bottom edge and 50% centres the crop.",
    }),
    angle: F.number("Rotation angle", 90, {
      min: -360,
      max: 360,
      step: 1,
      unit: "°",
      visibleWhen: { field: "operation", is: ["rotate"] },
      hint: "Positive angles turn clockwise. The canvas grows to hold the whole rotated image.",
    }),
    flip: F.choice(
      "Flip",
      "none",
      [
        ["none", "None"],
        ["h", "Horizontal"],
        ["v", "Vertical"],
        ["both", "Both"],
      ],
      {
        control: "segmented",
        visibleWhen: { field: "operation", is: ["rotate"] },
      },
    ),
    borderWidth: F.number("Border width", 24, {
      min: 0,
      max: 200,
      step: 1,
      unit: "px",
      visibleWhen: { field: "operation", is: ["frame"] },
      hint: "The frame is added on every side; 0 leaves the image size unchanged.",
    }),
    borderColor: F.color("Border colour", "#F4F0E8", {
      visibleWhen: { field: "operation", is: ["frame"] },
      hint: "The frame is painted in this colour while the image keeps its own transparency.",
    }),
    radius: F.number("Corner radius", 32, {
      min: 0,
      max: 500,
      step: 1,
      unit: "px",
      visibleWhen: { field: "operation", is: ["round"] },
      hint: "Clamped to half the shorter side. The corners outside the radius stay transparent.",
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
  primaryAction: "Transform",
  produces: { type: "files", tokens: ["image", "zip"], arity: "one" },
  presets: [
    {
      slug: "batch-crop",
      name: "Batch Crop to Ratio",
      description:
        "Crop a batch of images to one exact ratio, choose the focal offset and download every result in a ZIP.",
      category: "images",
      alsoIn: [],
      keywords: [
        "batch crop",
        "crop to ratio",
        "bulk crop images",
        "aspect ratio crop",
        "image zip",
      ],
      locked: { operation: "crop" },
      copy: {
        example: "640×420 at 1:1 → 420×420 in every image · one ZIP",
        howTo: [
          "Drop two or more images",
          "Type the ratio, then choose a rectangle crop and the focal offset",
          "Transform the batch, then download the ZIP",
        ],
        faq: [
          {
            q: "How is the crop positioned?",
            a: "The horizontal and vertical sliders place the crop window. At 50% it is centred; at 0% or 100% it touches that edge.",
          },
          {
            q: "Which ratio should I use?",
            a: "Use 1:1 for squares, 4:3 or 3:2 for photos and 16:9 for widescreen. The ratio is parsed exactly as written, so any positive width:height pair works.",
          },
        ],
      },
    },
    {
      slug: "batch-rotate",
      name: "Batch Rotate",
      description:
        "Rotate a batch of images by any angle with optional flips, then download the whole set as one tidy ZIP.",
      category: "images",
      alsoIn: [],
      keywords: [
        "batch rotate",
        "bulk rotate images",
        "rotate photos",
        "straighten photos",
        "image zip",
      ],
      locked: { operation: "rotate" },
      copy: {
        example: "10 photos at 90° → 10 rotated PNGs in batch-rotate.zip",
        howTo: [
          "Drop the images to rotate",
          "Set the clockwise angle and, if needed, a flip",
          "Transform the batch and download the ZIP",
        ],
        faq: [
          {
            q: "What happens at an angle that is not 90°?",
            a: "The output canvas grows to hold the whole rotated image. The corners that no source pixel reaches stay transparent instead of being filled white.",
          },
          {
            q: "Do the original names survive?",
            a: "Yes. Every entry keeps the original file stem and gains a rotation suffix. Two files with the same name get numbered so the ZIP never overwrites one.",
          },
        ],
      },
    },
    {
      slug: "circle-crop",
      name: "Circle Crop",
      description: "Crop an image to a centred square and mask it into a transparent circle PNG.",
      category: "images",
      alsoIn: [],
      keywords: [
        "circle crop",
        "round crop",
        "circular image",
        "profile picture crop",
        "transparent png",
      ],
      locked: { operation: "crop", cropShape: "circle" },
      copy: {
        example: "640×420 → a 420×420 circle with transparent corners",
        howTo: [
          "Drop a photo",
          "Keep the circle crop shape; the square window is centred automatically",
          "Transform and download the transparent PNG",
        ],
        faq: [
          {
            q: "Why is the result square?",
            a: "A circle needs a square frame. The tool takes the largest centred square that fits and masks everything outside the circle to transparent.",
          },
          {
            q: "Can I move the circle?",
            a: "Yes. The horizontal and vertical offsets move the square window before the circular mask is applied.",
          },
        ],
      },
    },
    {
      slug: "image-border",
      name: "Add Border & Frame",
      description:
        "Add a solid border frame around one or many images and keep transparency inside a PNG.",
      category: "images",
      alsoIn: [],
      keywords: ["image border", "add frame", "photo border", "picture frame", "transparent png"],
      locked: { operation: "frame" },
      copy: {
        example: "640×420 with a 24 px cream border → 688×468 PNG",
        howTo: [
          "Drop one image or a batch",
          "Choose the border width and colour",
          "Transform, then download the PNG or the ZIP for a batch",
        ],
        faq: [
          {
            q: "Is the border added inside or outside?",
            a: "Outside. The output is the source size plus twice the border width, so no part of the photo is covered.",
          },
          {
            q: "Does the frame flatten transparency?",
            a: "No. The border is painted, and the source pixels keep their own alpha. PNG output preserves both.",
          },
        ],
      },
    },
    {
      slug: "image-flip",
      name: "Image Flipper",
      description:
        "Flip an image horizontally or vertically, or mirror it both ways, and download a PNG.",
      category: "images",
      alsoIn: [],
      keywords: ["flip image", "mirror image", "horizontal flip", "vertical flip", "reverse photo"],
      locked: { operation: "rotate", flip: "h" },
      defaults: { angle: 0 },
      copy: {
        example: "sample.png flipped horizontally → sample-flipx.png",
        howTo: [
          "Drop the image to mirror",
          "Keep the horizontal flip, or switch to vertical or both",
          "Transform and download the PNG",
        ],
        faq: [
          {
            q: "What is the difference between a flip and a rotation?",
            a: "A flip mirrors the image across an axis, while a rotation turns it around the centre. The angle stays at zero here so the result is a pure mirror by default.",
          },
          {
            q: "Does flipping keep transparency?",
            a: "Yes. The mirrored pixels keep their alpha and the PNG output keeps the transparent areas transparent.",
          },
        ],
      },
    },
    {
      slug: "image-transform",
      name: "Rotate, Flip & Crop (Batch)",
      description:
        "Rotate, flip and crop images in one local batch, with a selector for each operation.",
      category: "images",
      alsoIn: [],
      keywords: [
        "image transform",
        "rotate flip crop",
        "batch image editor",
        "photo transformer",
        "crop rotate flip",
      ],
      defaults: { operation: "rotate" },
      copy: {
        example: "one selector → crop, rotate, frame or round a whole batch",
        howTo: [
          "Drop one image or a batch",
          "Pick crop, rotate, frame or rounded corners and tune that operation",
          "Transform and download the single PNG or the batch ZIP",
        ],
        faq: [
          {
            q: "Can one run rotate and crop together?",
            a: "Pick one operation per run. Rotate the batch first, then run the result through Crop to ratio, or chain the presets in a recipe.",
          },
          {
            q: "How do I know which controls apply?",
            a: "Only the fields for the chosen operation appear. Crop shows a ratio and offsets, rotate shows an angle and flip, frame shows a width and colour, and round shows a radius.",
          },
        ],
      },
    },
    {
      slug: "rounded-corners",
      name: "Rounded Corners",
      description:
        "Round the corners of an image with an exact pixel radius while keeping the outside transparent.",
      category: "images",
      alsoIn: [],
      keywords: [
        "rounded corners",
        "round image corners",
        "corner radius",
        "transparent corners",
        "png",
      ],
      locked: { operation: "round" },
      copy: {
        example: "640×420 with a 32 px radius → transparent rounded PNG",
        howTo: [
          "Drop one image or a batch",
          "Set the corner radius in pixels",
          "Transform and download the PNG or the batch ZIP",
        ],
        faq: [
          {
            q: "What is the largest radius?",
            a: "The radius is clamped to half the shorter side, which turns the shape into a capsule or a full circle without overflowing the canvas.",
          },
          {
            q: "Are the corners white or transparent?",
            a: "Transparent. The canvas starts empty and only the rounded image is drawn, so the PNG keeps real alpha outside the corners.",
          },
        ],
      },
    },
  ],
})
