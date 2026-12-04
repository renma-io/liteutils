import {
  checkboxField,
  colorField,
  numberField,
  options,
  rangeField,
  selectField,
  textField,
} from "./_helpers.mjs"

export default {
  "image-resize": {
    fields: [
      selectField(
        "mode",
        "Resize by",
        "pixels",
        options(["pixels", "Pixels"], ["percent", "Percent"]),
      ),
      numberField("width", "Width", 800, { min: 1, step: 1, unit: "px" }),
      numberField("height", "Height", 600, { min: 1, step: 1, unit: "px" }),
      numberField("percent", "Scale", 50, {
        min: 1,
        max: 400,
        step: 1,
        unit: "%",
        hint: "Used when Resize by is Percent.",
      }),
      checkboxField("lockAspect", "Lock aspect ratio", true),
    ],
    exampleInput: {
      mode: "pixels",
      width: "320",
      height: "210",
      percent: "50",
      lockAspect: "true",
    },
    featured: true,
  },
  "image-convert": {
    fields: [
      selectField(
        "format",
        "Format",
        "webp",
        options(["webp", "WebP"], ["jpeg", "JPEG"], ["png", "PNG"], ["avif", "AVIF"]),
      ),
      rangeField("quality", "Quality", 90, 1, 100, 1, {
        unit: "%",
        hint: "Applies to JPEG, WebP, and AVIF. PNG is always lossless.",
      }),
    ],
    exampleInput: { format: "webp", quality: "90" },
  },
  "image-compress": {
    fields: [
      selectField(
        "format",
        "Output format",
        "webp",
        options(["webp", "WebP"], ["jpeg", "JPEG"], ["png", "PNG"]),
      ),
      rangeField("quality", "Quality", 75, 10, 100, 1, {
        unit: "%",
        hint: "Lower quality makes a smaller file. PNG ignores this slider.",
      }),
    ],
    exampleInput: { format: "webp", quality: "75" },
  },
  "image-crop": {
    fields: [
      selectField(
        "ratio",
        "Aspect ratio",
        "1:1",
        options(
          ["1:1", "Square"],
          ["4:3", "4:3"],
          ["3:2", "3:2"],
          ["16:9", "16:9"],
          ["9:16", "9:16"],
          ["4:5", "4:5"],
          ["3:4", "3:4"],
          ["2:3", "2:3"],
        ),
      ),
      rangeField("offsetX", "Horizontal offset", 50, 0, 100, 1, { unit: "%" }),
      rangeField("offsetY", "Vertical offset", 50, 0, 100, 1, { unit: "%" }),
    ],
    exampleInput: { ratio: "16:9", offsetX: "50", offsetY: "50" },
  },
  "image-rotate": {
    fields: [
      numberField("angle", "Angle", 90, { min: -360, max: 360, step: 1, unit: "°" }),
      checkboxField("flipHorizontal", "Flip horizontal", false),
      checkboxField("flipVertical", "Flip vertical", false),
    ],
    exampleInput: { angle: "90", flipHorizontal: "false", flipVertical: "false" },
  },
  "image-watermark": {
    fields: [
      textField("text", "Watermark text", "© Liteutils", {
        placeholder: "© Liteutils",
        hint: "Keep it short so it stays legible on small images.",
      }),
      rangeField("opacity", "Opacity", 40, 5, 100, 1, { unit: "%" }),
      selectField(
        "corner",
        "Corner",
        "bottom-right",
        options(
          ["bottom-right", "Bottom right"],
          ["bottom-left", "Bottom left"],
          ["top-right", "Top right"],
          ["top-left", "Top left"],
          ["center", "Center"],
        ),
      ),
      rangeField("size", "Text size", 5, 2, 15, 1, {
        unit: "%",
        hint: "Percentage of the image's shorter side.",
      }),
    ],
    exampleInput: {
      text: "© Liteutils",
      opacity: "40",
      corner: "bottom-right",
      size: "5",
    },
  },
  "image-to-base64": {
    fields: [],
    exampleInput: {},
  },
  "image-palette": {
    fields: [
      rangeField("colors", "Colors", 6, 2, 6, 1, {
        hint: "Up to six CSS-ready swatches.",
      }),
    ],
    exampleInput: { colors: "6" },
  },
  "favicon-generator": {
    fields: [
      textField("letter", "Letter fallback", "L", {
        hint: "Used when no image is staged.",
      }),
      colorField("background", "Letter background", "#E4572E"),
      selectField(
        "shape",
        "Letter shape",
        "rounded",
        options(["rounded", "Rounded"], ["square", "Square"], ["circle", "Circle"]),
      ),
    ],
    exampleInput: { letter: "L", background: "#E4572E", shape: "rounded" },
  },
  "remove-background": {
    fields: [
      rangeField("tolerance", "Tolerance", 24, 0, 100, 1, {
        unit: "%",
        hint: "Raise it for gradients and shadows; lower it to keep fine edges.",
      }),
    ],
    exampleInput: { tolerance: "24" },
  },
  "screenshot-studio": {
    fields: [
      numberField("padding", "Padding", 24, { min: 0, max: 160, step: 1, unit: "px" }),
      colorField("background", "Background", "#F4F0E8"),
      textField("caption", "Caption", "Made with Liteutils", {
        placeholder: "Optional caption",
      }),
      checkboxField("shadow", "Drop shadow", true),
      numberField("radius", "Corner radius", 12, { min: 0, max: 64, step: 1, unit: "px" }),
    ],
    exampleInput: {
      padding: "24",
      background: "#F4F0E8",
      caption: "Made with Liteutils",
      shadow: "true",
      radius: "12",
    },
  },
  "image-compare": {
    fields: [
      selectField(
        "mode",
        "View",
        "side-by-side",
        options(["side-by-side", "Side by side"], ["difference", "Difference"]),
      ),
      numberField("gap", "Gap", 16, { min: 0, max: 64, step: 1, unit: "px" }),
    ],
    exampleInput: { mode: "side-by-side", gap: "16" },
  },
}
