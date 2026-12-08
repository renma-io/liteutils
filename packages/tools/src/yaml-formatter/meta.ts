import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TEXT = [
  "name: Liteutils",
  "tags:",
  "  - local",
  "  - private",
  "settings:",
  "  theme: paper",
  "  density: 2",
].join("\n")

export const meta = defineMeta({
  id: "yaml-formatter",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("YAML or JSON", DEFAULT_TEXT, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".yaml", ".yml", ".json"],
      hint: "Mappings, lists, quoted scalars, comments and block scalars are supported.",
    }),
    mode: F.choice(
      "Mode",
      "format",
      [
        ["format", "Format YAML"],
        ["to-json", "YAML to JSON"],
        ["from-json", "JSON to YAML"],
      ],
      {
        control: "select",
        hint: "The formatter preset locks this to YAML; the converter can switch.",
      },
    ),
    indent: F.choice(
      "Indent",
      "2",
      [
        ["2", "2 spaces"],
        ["4", "4 spaces"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["format", "from-json"] } },
    ),
    sortKeys: F.toggle("Sort keys", false, {
      visibleWhen: { field: "mode", is: ["format", "to-json", "from-json"] },
      hint: "Alphabetical keys make a large document easier to diff.",
    }),
  },
  presets: [
    {
      slug: "yaml-formatter",
      name: "YAML Formatter",
      description:
        "Indent, tidy and validate a YAML document, with an optional alphabetical key order.",
      category: "developer",
      keywords: [
        "yaml formatter",
        "format yaml",
        "yaml validator",
        "pretty print yaml",
        "yaml indentation",
      ],
      locked: { mode: "format" },
      copy: {
        example: "a cramped Kubernetes snippet → two-space indentation with one key per line",
        howTo: [
          "Paste YAML, or drop a .yaml or .yml file",
          "Choose two or four spaces and whether to sort keys",
          "Copy the formatted document",
        ],
        faq: [
          {
            q: "Which YAML features are supported?",
            a: "Mappings, sequences, plain and quoted scalars, comments, flow collections and literal or folded block scalars. Anchors, aliases, custom tags and multi-document streams return a line-numbered error instead of being passed through unsafely.",
          },
          {
            q: "Does it keep comments?",
            a: "No. Formatting re-emits the data, so full-line and inline comments are dropped. Keep a copy of the annotated source when the comments are part of the document.",
          },
          {
            q: "Is the YAML uploaded?",
            a: "No. The parser and writer are bundled local code; the document stays in this tab.",
          },
        ],
      },
    },
    {
      slug: "yaml-json",
      name: "YAML ⇄ JSON",
      description:
        "Convert YAML to JSON or JSON to YAML locally, with the same indentation and key-order controls.",
      category: "data",
      keywords: [
        "yaml to json",
        "json to yaml",
        "yaml json converter",
        "convert yaml",
        "yaml parser",
      ],
      defaults: { mode: "to-json" },
      copy: {
        example: "a values.yaml file → indented JSON, or a JSON config → clean YAML",
        howTo: [
          "Paste YAML or JSON, or drop either file",
          "Pick YAML to JSON or JSON to YAML",
          "Copy the converted document",
        ],
        faq: [
          {
            q: "What changes in the conversion?",
            a: "Only syntax. Keys, arrays, numbers, booleans and null values keep their meaning. YAML comments cannot survive JSON, and YAML anchors or tags are rejected rather than silently expanded.",
          },
          {
            q: "Why did a date become a string?",
            a: "The reader keeps date-looking text as a string so a timezone or office-suite conversion cannot move it. Add a real timestamp parser in your application when the value must be a date object.",
          },
          {
            q: "Can it read multiple YAML documents?",
            a: "No. Split a multi-document stream into separate runs. The error names the line of the second document marker.",
          },
        ],
      },
    },
  ],
})
