import {
  checkboxField,
  colorField,
  numberField,
  options,
  selectField,
  textareaField,
  textField,
} from "./_helpers.mjs"

export default {
  "color-tools": {
    inputMode: "none",
    fields: [
      colorField("color", "Color", "#F4A261"),
      textField("name", "Label (optional)", "Marigold", {
        hint: "A note that travels with the converted values.",
      }),
    ],
    exampleInput: { color: "#F4A261", name: "Marigold" },
    featured: true,
  },
  "contrast-checker": {
    inputMode: "none",
    fields: [
      colorField("foreground", "Text color", "#111111"),
      colorField("background", "Background", "#F4F0E8"),
    ],
    exampleInput: { foreground: "#111111", background: "#F4F0E8" },
    featured: true,
  },
  "palette-generator": {
    inputMode: "none",
    fields: [
      colorField("base", "Base color", "#F4A261"),
      selectField(
        "harmony",
        "Harmony",
        "complementary",
        options(
          ["complementary", "Complementary"],
          ["analogous", "Analogous"],
          ["triadic", "Triadic"],
          ["tetradic", "Tetradic"],
        ),
      ),
      numberField("steps", "Shades and tints", 5, { min: 1, max: 12, step: 1 }),
    ],
    exampleInput: { base: "#F4A261", harmony: "complementary", steps: "5" },
  },
  "gradient-generator": {
    inputMode: "none",
    fields: [
      selectField(
        "type",
        "Gradient type",
        "linear",
        options(["linear", "Linear"], ["radial", "Radial"], ["conic", "Conic"]),
      ),
      numberField("angle", "Angle", 135, { min: 0, max: 360, step: 1, unit: "deg" }),
      selectField(
        "shape",
        "Radial shape",
        "circle",
        options(["circle", "Circle"], ["ellipse", "Ellipse"]),
      ),
      textField("position", "Position", "center", {
        hint: "Any CSS position, such as center or 50% 40%.",
      }),
      textareaField("colors", "Colors and stops", "#F4A261, #E76F51", {
        hint: "Comma or newline separated. Add a stop with 0%, 40%, or 80%.",
      }),
    ],
    exampleInput: {
      type: "linear",
      angle: "135",
      shape: "circle",
      position: "center",
      colors: "#F4A261, #E76F51",
    },
  },
  "css-shadow": {
    inputMode: "text",
    fields: [checkboxField("inset", "Inset every layer", false)],
    exampleInput: {
      inset: "false",
      text: "0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18)",
    },
  },
  "border-radius": {
    inputMode: "none",
    fields: [
      selectField(
        "mode",
        "Mode",
        "rounded",
        options(["rounded", "Rounded corners"], ["organic", "Organic blob"]),
      ),
      selectField("unit", "Corner unit", "px", options(["px", "Pixels"], ["%", "Percent"])),
      numberField("topLeft", "Top left", 12, { min: 0, max: 500, step: 1 }),
      numberField("topRight", "Top right", 4, { min: 0, max: 500, step: 1 }),
      numberField("bottomRight", "Bottom right", 12, { min: 0, max: 500, step: 1 }),
      numberField("bottomLeft", "Bottom left", 4, { min: 0, max: 500, step: 1 }),
    ],
    exampleInput: {
      mode: "rounded",
      unit: "px",
      topLeft: "12",
      topRight: "4",
      bottomRight: "12",
      bottomLeft: "4",
    },
  },
  "type-scale": {
    inputMode: "none",
    fields: [
      numberField("base", "Base size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
      numberField("ratio", "Ratio", 1.25, { min: 1.01, max: 4, step: 0.01 }),
      numberField("steps", "Steps", 6, { min: 1, max: 24, step: 1 }),
    ],
    exampleInput: { base: "16", ratio: "1.25", steps: "6" },
  },
  "px-to-rem": {
    inputMode: "none",
    fields: [
      numberField("value", "Value", 16, { min: 0, step: 0.01 }),
      selectField("unit", "Unit", "px", options(["px", "Pixels"], ["rem", "Rem"], ["em", "Em"])),
      numberField("root", "Root size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
      numberField("parent", "Parent size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
    ],
    exampleInput: { value: "16", unit: "px", root: "16", parent: "16" },
  },
  "svg-optimizer": {
    inputMode: "text",
    fields: [
      checkboxField("stripMetadata", "Strip editor metadata", true, {
        hint: "Comments, <metadata>, and editor-only attributes are removed.",
      }),
    ],
    exampleInput: {
      stripMetadata: "true",
      text: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <!-- exported from a drawing app -->
  <metadata>made on a laptop</metadata>
  <title>Sun stamp</title>
  <circle cx="60" cy="60" r="46" fill="#F4A261">
    <animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite" />
  </circle>
</svg>`,
    },
  },
  "svg-to-png": {
    inputMode: "text",
    fields: [
      numberField("width", "Output width", 512, { min: 1, max: 8192, step: 1, unit: "px" }),
      numberField("height", "Output height", 512, {
        min: 0,
        max: 8192,
        step: 1,
        unit: "px",
        hint: "Use 0 to keep the SVG aspect ratio.",
      }),
      colorField("background", "Background", "#FFFFFF"),
      checkboxField("transparent", "Transparent background", true),
    ],
    exampleInput: {
      width: "512",
      height: "512",
      background: "#FFFFFF",
      transparent: "true",
      text: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="48" fill="#F4F0E8" />
  <circle cx="128" cy="128" r="82" fill="#F4A261" />
  <path d="M92 132l26 26 52-60" fill="none" stroke="#211D17" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
</svg>`,
    },
  },
  "css-pattern-generator": {
    inputMode: "none",
    fields: [
      selectField(
        "pattern",
        "Pattern",
        "dots",
        options(
          ["dots", "Dots"],
          ["grid", "Grid"],
          ["stripes", "Stripes"],
          ["checkerboard", "Checkerboard"],
          ["crosshatch", "Crosshatch"],
        ),
      ),
      numberField("size", "Tile size", 12, { min: 2, max: 200, step: 1, unit: "px" }),
      colorField("foreground", "Ink", "#111111"),
      colorField("background", "Paper", "#F4F0E8"),
    ],
    exampleInput: {
      pattern: "dots",
      size: "12",
      foreground: "#111111",
      background: "#F4F0E8",
    },
  },
  "color-blindness-simulator": {
    inputMode: "text",
    fields: [
      selectField(
        "simulation",
        "Preview",
        "all",
        options(
          ["all", "All four types"],
          ["protanopia", "Protanopia"],
          ["deuteranopia", "Deuteranopia"],
          ["tritanopia", "Tritanopia"],
          ["achromatopsia", "Achromatopsia"],
        ),
      ),
    ],
    exampleInput: {
      simulation: "all",
      text: "#E76F51\n#2A9D8F\n#F4A261",
    },
  },
}
