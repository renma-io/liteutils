import { F, defineMeta } from "@liteutils/toolkit"

const pretty = (value: unknown): string => JSON.stringify(value, null, 2)

const NESTED_SAMPLE = pretty({
  user: {
    name: "Ada Lovelace",
    roles: ["admin", "editor"],
    "address.book": { city: "London", country: "UK" },
    preferences: {},
  },
  active: true,
})

const UNFLATTEN_SAMPLE = pretty({
  "user.name": "Ada Lovelace",
  "user.roles[0]": "admin",
  "user.roles[1]": "editor",
  'user["address.book"].city': "London",
  'user["address.book"].country': "UK",
  "user.preferences": {},
  active: true,
})

const ESCAPE_SAMPLE = [
  'Ada said "hello" to the compiler.',
  "Path: C:\\Users\\Ada",
  "Tabs\tand a new line.",
  "Emoji: 😀",
].join("\n")

const MINIFY_SAMPLE = pretty({
  name: "Liteutils",
  local: true,
  tools: [{ slug: "json-minifier", version: 1 }],
})

const PATH_SAMPLE = pretty({
  team: [
    { name: "Ada", skills: ["math", "logic"] },
    { name: "Grace", skills: ["compilers"] },
  ],
  active: true,
})

const SORT_SAMPLE = pretty({
  zebra: 1,
  alpha: { zulu: true, bravo: [3, 2, 1] },
  middle: "value",
})

const TYPESCRIPT_SAMPLE = pretty([
  {
    id: 1,
    name: "Ada Lovelace",
    active: true,
    tags: ["math", "logic"],
    profile: { city: "London", score: 98 },
    note: null,
  },
  {
    id: 2,
    name: "Grace Hopper",
    active: false,
    tags: [],
    profile: { city: "New York" },
    team: "Compiler",
  },
])

export const JSON_TRANSFORM_SAMPLES = {
  escape: ESCAPE_SAMPLE,
  flatten: NESTED_SAMPLE,
  minify: MINIFY_SAMPLE,
  path: PATH_SAMPLE,
  sort: SORT_SAMPLE,
  typescript: TYPESCRIPT_SAMPLE,
  unescape: JSON.stringify(ESCAPE_SAMPLE),
  unflatten: UNFLATTEN_SAMPLE,
} as const

/**
 * One compute implementation serves the eight JSON transform inventory pages.
 * Every operation is a pure text transform: no worker, file writer or remote
 * service is involved, and JavaScript is never evaluated from user input.
 */
export const meta = defineMeta({
  id: "json-transform",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "json",
  accepts: ["json", "text"],
  fields: {
    text: F.text("JSON", NESTED_SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".json", ".txt"],
      placeholder: "Paste JSON, escaped text, or drop a .json or .txt file",
    }),
    operation: F.choice(
      "Operation",
      "flatten",
      [
        ["escape", "Escape a JSON string"],
        ["flatten", "Flatten nested JSON"],
        ["minify", "Minify JSON"],
        ["path", "Test a JSONPath"],
        ["sort", "Sort keys recursively"],
        ["typescript", "Infer TypeScript types"],
        ["unescape", "Unescape a JSON string"],
        ["unflatten", "Unflatten paths"],
      ],
      {
        control: "select",
        hint: "Each preset locks its own operation; every answer is computed in this tab.",
      },
    ),
    indent: F.choice(
      "Indentation",
      "2",
      [
        ["2", "2 spaces"],
        ["4", "4 spaces"],
        ["tab", "Tab"],
      ],
      {
        visibleWhen: { field: "operation", is: ["flatten", "path", "sort", "unflatten"] },
        hint: "Applies to JSON answers. Minified output stays compact.",
      },
    ),
    path: F.text("JSONPath query", "$.team[1].skills[0]", {
      visibleWhen: { field: "operation", is: ["path"] },
      mono: true,
      hint: 'Use $ for the root, .name or ["name"] for keys, and [0] for indexes. Wildcards, filters, slices and recursive descent are not supported.',
    }),
    typeName: F.text("Root type name", "Root", {
      visibleWhen: { field: "operation", is: ["typescript"] },
      hint: "Invalid names are made into a safe TypeScript identifier and a warning explains the change.",
    }),
    escapeQuoted: F.toggle("Wrap in JSON quotes", true, {
      visibleWhen: { field: "operation", is: ["escape"] },
      hint: "On gives a complete JSON string literal; off gives only the escaped content.",
    }),
  },
  presets: [
    {
      slug: "json-escape",
      name: "JSON Escape",
      description:
        "Escape quotes, backslashes and line breaks into a JSON string literal you can paste anywhere.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json escape",
        "escape json",
        "json string escape",
        "escape quotes",
        "json encode",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.escape, operation: "escape" },
      locked: { operation: "escape" },
      copy: {
        example: 'Ada said "hello" → "Ada said \\"hello\\""',
        howTo: [
          "Paste plain text or a JSON fragment into the input pane",
          "Choose whether the answer keeps its outer JSON quotes",
          "Copy the escaped string into JSON, JavaScript or a log line",
        ],
        faq: [
          {
            q: "Does the answer include quotes?",
            a: "Yes by default. Keep Wrap in JSON quotes on for a complete JSON string literal, or turn it off when the surrounding code already adds the quotes.",
          },
          {
            q: "What characters are escaped?",
            a: "Double quotes, backslashes and every control character such as newline, tab and carriage return are escaped. Emoji and other non-ASCII text stay readable.",
          },
        ],
      },
    },
    {
      slug: "json-flatten",
      name: "JSON Flatten",
      description:
        "Flatten nested JSON into dot and bracket paths, preserving arrays, empty containers and special keys.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json flatten", "flatten json", "dot notation", "json paths", "nested json"],
      defaults: { text: JSON_TRANSFORM_SAMPLES.flatten, operation: "flatten" },
      locked: { operation: "flatten" },
      copy: {
        example: '{"user":{"roles":["admin"]}} → {"user.roles[0]":"admin"}',
        howTo: [
          "Paste a JSON object or array into the input pane",
          "Flattening turns every leaf into one dot or bracket path",
          "Copy the flat object, then unflatten it to rebuild the document",
        ],
        faq: [
          {
            q: "How are keys that contain dots or brackets handled?",
            a: 'They use a quoted bracket such as ["address.book"]. That keeps a literal dotted key separate from a nested object path.',
          },
          {
            q: "What happens to empty objects and arrays?",
            a: "They stay as explicit {} or [] values at their own path, so unflattening can restore them instead of dropping the container.",
          },
        ],
      },
    },
    {
      slug: "json-minifier",
      name: "JSON Minifier",
      description:
        "Strip spaces and line breaks from JSON and see exactly how many characters the compact form saves.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json minifier",
        "minify json",
        "compress json",
        "json compressor",
        "remove whitespace",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.minify, operation: "minify" },
      locked: { operation: "minify" },
      copy: {
        example: '{ "name": "Liteutils" } → {"name":"Liteutils"}',
        howTo: [
          "Paste formatted JSON into the input pane",
          "Minifying removes every insignificant space and line break",
          "Copy the compact JSON or compare the saved character count",
        ],
        faq: [
          {
            q: "Does minifying change the data?",
            a: "No. It removes whitespace only, and key order, values and number spelling are preserved. The result is parsed again before it is shown.",
          },
          {
            q: "What if the input is invalid?",
            a: "The page returns a notice with the line and column from the parser instead of producing a broken compact file.",
          },
        ],
      },
    },
    {
      slug: "json-path",
      name: "JSONPath Tester",
      description:
        "Test a safe JSONPath query with dot names, quoted keys and array indexes, all inside this tab.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["jsonpath", "jsonpath tester", "json query", "json path", "query json"],
      defaults: { text: JSON_TRANSFORM_SAMPLES.path, operation: "path" },
      locked: { operation: "path" },
      copy: {
        example: '$.team[1].skills[0] → "compilers"',
        howTo: [
          "Paste JSON and enter a query that starts with $ for the root",
          'Use .name, ["special name"] or [0] to walk the document',
          "Copy the matched value, or read the notice when nothing matches",
        ],
        faq: [
          {
            q: "Which JSONPath features are supported?",
            a: "Only root $, dot names, quoted bracket keys and non-negative array indexes. Wildcards, recursive descent, filters, slices, unions and negative indexes are rejected with a clear notice.",
          },
          {
            q: "Is the query evaluated as code?",
            a: "No. A small parser turns the query into key and index steps, and those steps read plain JSON values. Nothing from the input is evaluated.",
          },
        ],
      },
    },
    {
      slug: "json-sort-keys",
      name: "JSON Sort Keys",
      description:
        "Sort every object key recursively while leaving array order and the values themselves untouched.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json sort keys",
        "sort json",
        "json key sorter",
        "alphabetize json",
        "json organizer",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.sort, operation: "sort" },
      locked: { operation: "sort" },
      copy: {
        example: '{"zebra":1,"alpha":{"zulu":true}} → {"alpha":{"zulu":true},"zebra":1}',
        howTo: [
          "Paste JSON into the input pane",
          "Every object is sorted by key from the root down",
          "Copy the deterministic result; arrays keep their original order",
        ],
        faq: [
          {
            q: "Are nested objects sorted too?",
            a: "Yes. Sorting runs recursively through every object, while array entries are visited in place so list order never changes.",
          },
          {
            q: "Is the sort locale-aware?",
            a: "No. Keys use a stable code-unit comparison, so the same input always produces the same order on every device.",
          },
        ],
      },
    },
    {
      slug: "json-to-typescript",
      name: "JSON to TypeScript",
      description:
        "Turn a JSON sample into TypeScript interfaces with inferred unions, optional fields and safe names.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json to typescript",
        "typescript interface",
        "json types",
        "generate types",
        "typescript types",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.typescript, operation: "typescript" },
      locked: { operation: "typescript" },
      copy: {
        example: '{"id":1,"name":"Ada"} → export interface Root { id: number; name: string }',
        howTo: [
          "Paste a JSON object, array or scalar sample",
          "Name the root type, then inspect the inferred interfaces",
          "Copy the TypeScript into your project and refine the names",
        ],
        faq: [
          {
            q: "How are array elements combined?",
            a: "Objects in one array are merged. A key missing from some entries becomes optional, and differing value types become a union such as string | number.",
          },
          {
            q: "What do empty values infer?",
            a: "An empty array infers unknown[] and an empty object infers Record<string, never>, because the sample contains no evidence for a narrower type.",
          },
        ],
      },
    },
    {
      slug: "json-unescape",
      name: "JSON Unescape",
      description:
        "Decode JSON escape sequences back into plain text, including Unicode escapes and surrogate pairs.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json unescape",
        "unescape json",
        "json decode",
        "remove escapes",
        "json string decode",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.unescape, operation: "unescape" },
      locked: { operation: "unescape" },
      copy: {
        example: '"Line one\\nLine two" → two lines of plain text',
        howTo: [
          "Paste a quoted JSON string or bare escaped content",
          "Unescaping decodes quotes, slashes, control characters and \\u sequences",
          "Copy the plain text for display, logs or another format",
        ],
        faq: [
          {
            q: "Must the input have quotes?",
            a: "No. A complete quoted JSON string is parsed as JSON; bare content is decoded directly, so both escaped forms work.",
          },
          {
            q: "What happens to an unknown escape?",
            a: "The page returns a notice naming the character position instead of guessing. JSON only allows the documented escape sequences.",
          },
        ],
      },
    },
    {
      slug: "json-unflatten",
      name: "JSON Unflatten",
      description:
        "Rebuild nested JSON from dot and bracket paths, with quoted keys, arrays and empty containers.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "json unflatten",
        "unflatten json",
        "dot notation json",
        "json rebuild",
        "nested json",
      ],
      defaults: { text: JSON_TRANSFORM_SAMPLES.unflatten, operation: "unflatten" },
      locked: { operation: "unflatten" },
      copy: {
        example: '{"user.roles[0]":"admin"} → {"user":{"roles":["admin"]}}',
        howTo: [
          "Paste a flat JSON object whose keys are paths",
          "Dot segments become objects and bracket numbers become arrays",
          "Copy the rebuilt document, or fix the notice when paths conflict",
        ],
        faq: [
          {
            q: "How do I use a key that contains a dot?",
            a: 'Quote it in brackets, for example ["address.book"]. A dot always separates object keys, so an unquoted address.book means two nested keys.',
          },
          {
            q: "Why does an array path fail?",
            a: "Array indexes must start at 0 and stay contiguous. A path such as [2] without [0] and [1] would invent empty entries, so the page explains the gap instead.",
          },
        ],
      },
    },
  ],
})

export const EXPECTED_PRESET_SLUGS = [
  "json-escape",
  "json-flatten",
  "json-minifier",
  "json-path",
  "json-sort-keys",
  "json-to-typescript",
  "json-unescape",
  "json-unflatten",
] as const
