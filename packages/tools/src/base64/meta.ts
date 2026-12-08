import { F, defineMeta } from "@liteutils/toolkit"

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const modeOption = (value: string | undefined): "encode" | "decode" =>
  value === "decode" ? "decode" : "encode"

/**
 * Replaces the frozen Base64 Encoder page. The text, mode, URL-safe and data
 * URL ids and defaults keep their old meaning, so a saved recipe decodes to the
 * same values.
 */
export const meta = defineMeta({
  id: "base64",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text", "json", "csv"],
  fields: {
    text: F.text("Text", "hello", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".json", ".csv"],
      placeholder: "Type or paste text, or drop a text file",
    }),
    mode: F.choice(
      "Mode",
      "encode",
      [
        ["encode", "Encode"],
        ["decode", "Decode"],
      ],
      { control: "segmented" },
    ),
    urlSafe: F.toggle("URL-safe alphabet", false, {
      hint: "Uses - and _ instead of + and /, without padding.",
    }),
    dataUrl: F.toggle("Data URL", false, {
      hint: "Prefixes encoded text with data:text/plain;charset=utf-8;base64,",
    }),
  },
  presets: [
    {
      slug: "base64",
      name: "Base64 Encoder",
      description: "Encode text as Base64 or decode a Base64 string back to readable text.",
      category: "developer",
      alsoIn: ["data", "text"],
      keywords: ["base64 encode", "base64 decode", "data url", "base64 converter"],
      featured: true,
      copy: {
        example: "hello → aGVsbG8=",
        howTo: [
          "Choose Encode or Decode",
          "Paste the text or Base64 payload",
          "Toggle URL-safe or Data URL when the receiving system needs it",
        ],
        faq: [
          {
            q: "Is Base64 encryption?",
            a: "No. Base64 is a reversible text encoding; anyone can decode it. Use Encrypt Text when the content needs a key.",
          },
          {
            q: "What does URL-safe change?",
            a: "It writes - and _ instead of + and / and removes padding, which is the form safe to place in a URL or file name.",
          },
        ],
      },
    },
    {
      slug: "base64-decode",
      name: "Base64 Decoder",
      description:
        "Turn a Base64 string back into readable text, including URL-safe values and data URLs.",
      category: "developer",
      keywords: ["base64 decoder", "decode base64", "base64 to text", "data url decode"],
      defaults: { text: "aGVsbG8sIHdvcmxkIQ==" },
      locked: { mode: "decode", urlSafe: false, dataUrl: false },
      copy: {
        example: "aGVsbG8sIHdvcmxkIQ== → hello, world!",
        howTo: [
          "Paste the Base64 string, with or without padding",
          "The decoder accepts the standard and URL-safe alphabets",
          "Copy the decoded text; nothing is sent anywhere",
        ],
        faq: [
          {
            q: "Why does the decoded text look broken?",
            a: "Base64 can carry any bytes, not only text. If the bytes are not valid UTF-8, the decoder stops and says so instead of showing replacement characters.",
          },
          {
            q: "Does it decode data URLs?",
            a: "Yes. A data:text/plain;charset=utf-8;base64 payload is split at the comma and decoded; a plain percent-encoded data URL is decoded as a URL component.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: modeOption(options["mode"]),
    urlSafe: booleanOption(options["urlSafe"], false),
    dataUrl: booleanOption(options["dataUrl"], false),
  }),
})
