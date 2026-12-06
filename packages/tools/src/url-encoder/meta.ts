import { F, defineMeta } from "@liteutils/toolkit"

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const modeOf = (value: string | undefined): "component" | "full" =>
  value === "full" ? "full" : "component"

export const meta = defineMeta({
  id: "url-encoder",
  kind: "compute",
  layout: "split-text",
  icon: "link",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text or URL", "a b&c", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Paste text or a URL, or drop a .txt or .md file",
    }),
    direction: F.choice("Direction", "encode", [
      ["encode", "Encode"],
      ["decode", "Decode"],
    ]),
    mode: F.choice("Scope", "component", [
      ["component", "Component or value"],
      ["full", "Whole URL"],
    ]),
    spaceAsPlus: F.toggle("Spaces as +", false, {
      hint: "Form-style encoding. Use this for query values, not paths.",
      visibleWhen: { field: "direction", is: ["encode"] },
    }),
    plusAsSpace: F.toggle("Treat + as space", true, {
      hint: "Query strings use + for spaces; path segments usually do not.",
      visibleWhen: { field: "direction", is: ["decode"] },
    }),
  },
  presets: [
    {
      slug: "url-encoder",
      name: "URL Encoder",
      description:
        "Percent-encode text, a path or a whole URL, with optional plus signs for spaces in query values.",
      category: "developer",
      keywords: ["url encoder", "percent encoding", "encode url", "query string", "url escape"],
      locked: { direction: "encode" },
      defaults: { text: "a b&c", mode: "component", spaceAsPlus: false },
      legacySlugs: [],
      copy: {
        example: "a b&c → a%20b%26c",
        howTo: [
          "Paste the value or URL to encode",
          "Choose a component or the whole URL",
          "Turn on spaces as plus for form-style query values",
        ],
        faq: [
          {
            q: "Should I encode the whole URL?",
            a: "Usually not. Encode values, not separators. Whole-URL mode keeps :, /, ? and & readable and only escapes characters that cannot appear in a URL.",
          },
          {
            q: "When should spaces become plus signs?",
            a: "Use plus signs for application/x-www-form-urlencoded query values. Paths and modern URL components should use %20 instead.",
          },
        ],
      },
    },
    {
      slug: "url-decoder",
      name: "URL Decoder",
      description:
        "Decode percent-encoded URLs, path segments and query values, with a readable query parameter table.",
      category: "developer",
      keywords: ["url decoder", "percent decode", "decode url", "query parameters", "url unescape"],
      locked: { direction: "decode" },
      defaults: { text: "a%20b%2Bc", mode: "component", plusAsSpace: true },
      legacySlugs: [],
      copy: {
        example: "a%20b%2Bc → a b+c",
        howTo: [
          "Paste the encoded URL or value",
          "Choose a component or the whole URL",
          "Read the decoded text and any query parameters",
        ],
        faq: [
          {
            q: "Does a plus sign become a space?",
            a: "In query strings, yes. The option is on by default because form encoding uses + for spaces; turn it off for a path segment that contains a literal plus.",
          },
          {
            q: "What happens to broken escapes?",
            a: "A sequence that is not valid percent-encoding is left as written, so a partial paste does not throw or lose the rest of the text.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => {
    if (legacySlug === "url-decoder") {
      return {
        direction: "decode",
        mode: modeOf(options["mode"]),
        plusAsSpace: asBoolean(options["plusAsSpace"], true),
      }
    }
    return {
      direction: "encode",
      mode: modeOf(options["mode"]),
      spaceAsPlus: asBoolean(options["spaceAsPlus"], false),
    }
  },
})
