import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = JSON.stringify(
  {
    name: "Liteutils",
    local: true,
    tools: 300,
    tags: ["offline", "private"],
    owner: { name: "Ada", plan: "pro" },
  },
  null,
  2,
)

const INDENT_OPTIONS = [
  ["2", "2 spaces"],
  ["4", "4 spaces"],
  ["tab", "Tab"],
] as const

export const meta = defineMeta({
  id: "json-studio",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "json",
  accepts: ["json", "text"],
  fields: {
    text: F.text("JSON", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".json", ".txt"],
      placeholder: "Paste JSON, or drop a .json or .txt file",
    }),
    view: F.choice(
      "View",
      "studio",
      [
        ["studio", "Format and inspect"],
        ["tree", "Tree viewer"],
        ["schema", "JSON Schema"],
        ["validate", "Validate"],
      ],
      { control: "select" },
    ),
    indent: F.choice("Indentation", "2", INDENT_OPTIONS, {
      visibleWhen: { field: "view", is: ["studio", "schema"] },
    }),
    sortKeys: F.toggle("Sort keys", false, {
      visibleWhen: { field: "view", is: ["studio"] },
      hint: "Object keys are sorted at every level in the formatted answer.",
    }),
    rootName: F.text("Schema title", "Root", {
      visibleWhen: { field: "view", is: ["schema"] },
      hint: "Written as the title of the generated schema; leave blank to omit it.",
    }),
    markRequired: F.toggle("Mark every property required", true, {
      visibleWhen: { field: "view", is: ["schema"] },
      hint: "Turn off when properties are optional in your data.",
    }),
  },
  presets: [
    {
      slug: "json-schema",
      name: "JSON Schema Generator",
      description:
        "Infer a draft 2020-12 JSON Schema from a sample document, with object properties, required keys and array items.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json schema", "schema generator", "json schema draft", "infer schema"],
      defaults: { text: SAMPLE, view: "schema", indent: "2", rootName: "Root" },
      locked: { view: "schema" },
      copy: {
        example: '{"name":"Ada"} → {"type":"object","properties":{"name":{"type":"string"}}}',
        howTo: [
          "Paste a representative JSON document or drop a .json file",
          "Give the root schema a title and choose whether every property is required",
          "Copy the generated schema into your validator or API project",
        ],
        faq: [
          {
            q: "How are arrays of mixed values handled?",
            a: "Objects and arrays are merged where possible. A genuinely mixed array becomes an anyOf list of its member schemas, which keeps the generated schema valid.",
          },
          {
            q: "Why does every key become required by default?",
            a: "The sample is treated as one complete document. Turn off Mark every property required when keys may be absent; the properties are still listed.",
          },
        ],
      },
    },
    {
      slug: "json-studio",
      name: "JSON Studio",
      description:
        "Format, sort and inspect JSON in one place, with type counts and an optional recursive key order.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json studio", "json formatter", "json inspector", "json pretty print"],
      defaults: { text: SAMPLE, view: "studio", indent: "2", sortKeys: false },
      locked: { view: "studio" },
      copy: {
        example: '{"b":1,"a":2} → sorted and indented JSON',
        howTo: [
          "Paste JSON or drop a .json file",
          "Pick an indentation and, if useful, sort keys",
          "Copy the formatted JSON and read the type counts",
        ],
        faq: [
          {
            q: "Does sorting reorder arrays?",
            a: "No. Only object keys are sorted; array order is data and is preserved exactly.",
          },
          {
            q: "Does it change the values?",
            a: "No. Formatting and key sorting only rearrange the same parsed values. Numbers, strings, nulls and booleans keep their meaning.",
          },
        ],
      },
    },
    {
      slug: "json-validator",
      name: "JSON Validator",
      description:
        "Check whether JSON is syntactically valid and get a line and column for the first broken token.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json validator", "validate json", "json syntax check", "json error"],
      defaults: { text: SAMPLE, view: "validate" },
      locked: { view: "validate" },
      copy: {
        example: '{"a":1,} → invalid JSON at line 1, column 8',
        howTo: [
          "Paste JSON or drop a .json file",
          "Read Valid JSON or the line and column of the first error",
          "Fix the token and run the check again",
        ],
        faq: [
          {
            q: "What counts as valid JSON?",
            a: "The parser follows the JSON grammar: double-quoted keys and strings, no trailing commas, no comments and no NaN or Infinity literals.",
          },
          {
            q: "Can it find every error at once?",
            a: "It reports the first syntax error because later positions are unreliable after the structure breaks. Fix that token, then validate again.",
          },
        ],
      },
    },
    {
      slug: "json-viewer",
      name: "JSON Viewer",
      description:
        "Explore JSON as a collapsible tree and a path table that names the type and preview of every node.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json viewer", "json tree", "json explorer", "json paths"],
      defaults: { text: SAMPLE, view: "tree", indent: "2" },
      locked: { view: "tree" },
      copy: {
        example: '{"owner":{"name":"Ada"}} → $.owner.name · string · "Ada"',
        howTo: [
          "Paste JSON or drop a .json file",
          "Read the tree, then use the path table to find a value",
          "Copy the formatted JSON if you need the original structure",
        ],
        faq: [
          {
            q: "How are keys with dots shown?",
            a: "The path table joins keys with dots for readability, so a key that itself contains a dot can look like two segments. Use the tree block when that distinction matters.",
          },
          {
            q: "How many rows are shown?",
            a: "The path table is capped at 300 nodes. The tree block still shows the parsed document, and the stats report the full node count.",
          },
        ],
      },
    },
  ],
})
