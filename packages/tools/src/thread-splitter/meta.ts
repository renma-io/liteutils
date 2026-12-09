import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "We shipped a smaller release this week. The parser now keeps your comments, the export names every file, and the settings panel no longer jumps when a long value is typed.",
  "Two things are still open: a Safari font fallback and a very long import. Both have a fix in review, and neither blocks the release.",
  "If you try it, send the browser name and the exact step that broke. Screenshots help, but the text you typed is the detail that usually finds the bug.",
].join("\n\n")

export const meta = defineMeta({
  id: "thread-splitter",
  kind: "compute",
  layout: "split-text",
  icon: "split",
  output: "text",
  accepts: ["text", "markdown", "json", "csv"],
  fields: {
    text: F.text("Thread text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Paste the whole thread, or drop a text file",
    }),
    limit: F.number("Post limit", 280, { min: 10, max: 5_000, step: 1, unit: "chars" }),
    numbering: F.choice(
      "Numbering",
      "fraction",
      [
        ["fraction", "1/4 at the end"],
        ["dot", "1. at the start"],
        ["none", "No numbers"],
      ],
      { control: "segmented" },
    ),
    breakWords: F.toggle("Split very long words", false, {
      hint: "When off, a word longer than the limit stays in one post.",
    }),
  },
  presets: [
    {
      slug: "thread-splitter",
      name: "Thread Splitter",
      description:
        "Cut a long post into numbered thread chunks at the platform's character limit, without cutting words.",
      category: "social",
      keywords: [
        "thread splitter",
        "split twitter thread",
        "mastodon thread",
        "character limit",
        "social thread",
      ],
      copy: {
        example: "A 700-character draft at 280 chars → three numbered posts",
        howTo: [
          "Paste the whole thread and set the platform's character limit",
          "Choose whether posts end with 1/4 or start with 1.",
          "Review the chunks, then copy them into the platform in order",
        ],
        faq: [
          {
            q: "Does the limit count characters or bytes?",
            a: "It counts Unicode characters, not bytes or UTF-16 units. Platforms may count emoji or links differently, so leave a little room when a post is close to the edge.",
          },
          {
            q: "Why does a post look shorter than the limit?",
            a: "The splitter reserves room for the numbering suffix before it packs words, so a 280-character limit with 1/4 numbering keeps the text itself below the ceiling.",
          },
          {
            q: "Can I keep paragraph breaks?",
            a: "Paragraph whitespace is collapsed into single spaces. Add a blank line inside a post afterwards if the platform's formatting matters to you.",
          },
        ],
      },
    },
  ],
})
