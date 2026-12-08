import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = '<a href="/desk">Ada & Bob’s notes</a>'
const ENCODED_SAMPLE = "&lt;p&gt;Tom &amp; Jerry&rsquo;s caf&eacute;&lt;/p&gt;"

const textOption = (value: string | undefined, fallback: string): string =>
  value === undefined || value.length === 0 ? fallback : value

/**
 * One implementation powers both directions. The encoder is deliberately a
 * text escaper, not an HTML sanitizer: it makes a string safe to place in
 * markup, and the copy says so.
 */
export const meta = defineMeta({
  id: "html-entities",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    dir: F.choice(
      "Direction",
      "encode",
      [
        ["encode", "Encode"],
        ["decode", "Decode"],
      ],
      { control: "segmented" },
    ),
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".html", ".htm", ".txt", ".xml", ".md"],
      placeholder: "Type or paste HTML or text, or drop a text file",
    }),
    encodeSet: F.choice(
      "Characters to encode",
      "markup",
      [
        ["markup", "Markup five"],
        ["minimal", "Only & < >"],
        ["aggressive", "Markup five + non-ASCII"],
      ],
      {
        control: "select",
        visibleWhen: { field: "dir", is: ["encode"] },
        hint: "The markup set also encodes double and single quotes.",
      },
    ),
  },
  presets: [
    {
      slug: "html-entities",
      name: "HTML Encoder",
      description:
        "Escape the characters that break HTML markup and copy a string that is safe inside an element or attribute.",
      category: "developer",
      keywords: [
        "html encoder",
        "html escape",
        "encode html entities",
        "escape html characters",
        "html entity encoder",
      ],
      locked: { dir: "encode" },
      defaults: { encodeSet: "markup" },
      copy: {
        example: "Ada & Bob’s <notes> → Ada &amp; Bob’s &lt;notes&gt;",
        howTo: [
          "Paste the text or HTML fragment to escape",
          "Choose the markup set, or add numeric references for non-ASCII characters",
          "Copy the encoded result into the page source",
        ],
        faq: [
          {
            q: "Does this make user input safe?",
            a: "Escaping the five markup characters prevents a browser from treating the text as tags or attributes, but it is not a complete sanitizer. URLs, CSS values and attributes such as href still need their own validation before they are inserted into a page.",
          },
          {
            q: "Should I encode quotes?",
            a: "Keep the markup five when the text may sit inside an attribute as well as between tags. If you know it only ever appears as element content, the minimal set produces shorter output.",
          },
          {
            q: "What does the non-ASCII option do?",
            a: "It turns every character outside the ASCII range into a numeric reference such as &#233;. That can help with a legacy editor that mangles UTF-8, but it makes the source longer and harder to read.",
          },
        ],
      },
    },
    {
      slug: "html-decode",
      name: "HTML Decoder",
      description:
        "Turn named and numeric HTML entities back into readable text, with unknown references left untouched.",
      category: "developer",
      keywords: [
        "html decoder",
        "decode html entities",
        "unescape html",
        "html entity decoder",
        "convert entities to text",
      ],
      locked: { dir: "decode" },
      defaults: { text: ENCODED_SAMPLE },
      copy: {
        example: "&lt;p&gt;Tom &amp; Jerry&lt;/p&gt; → <p>Tom & Jerry</p>",
        howTo: [
          "Paste the entity-encoded text",
          "Read the decoded characters and the reference count",
          "Copy the plain text back into the editor",
        ],
        faq: [
          {
            q: "Which entities are recognised?",
            a: "Numeric decimal and hexadecimal references are always decoded, along with the common named entities for punctuation, currency, maths, arrows and Latin-1 letters. An unknown name is left exactly as it was, so a page that uses a rare entity is not silently damaged.",
          },
          {
            q: "Can decoding introduce HTML?",
            a: "Yes. Decoding &lt;b&gt; produces a real <b> tag. That is the point of the tool, but do not paste decoded text into a trusted page without escaping it again; use the encoder for that.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => ({
    dir: options["dir"] === "decode" || legacySlug === "html-decode" ? "decode" : "encode",
    text: textOption(options["text"], legacySlug === "html-decode" ? ENCODED_SAMPLE : SAMPLE),
    encodeSet:
      options["encodeSet"] === "minimal" || options["encodeSet"] === "aggressive"
        ? options["encodeSet"]
        : "markup",
  }),
})
