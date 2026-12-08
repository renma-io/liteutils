import { F, defineMeta } from "@liteutils/toolkit"

const CAPTION_SAMPLE = [
  "Big news: our summer sale starts Friday!",
  "20% off everything in the shop,  and free local delivery.",
  "",
  "Bring a friend and say hi. #SmallBusiness",
].join("\n")

const HASHTAG_SAMPLE = "small business, handmade goods, local shop, summer sale"

const COUNTER_SAMPLE = "A short post that is ready for any network. #LocalShop @liteutils"

const PLATFORM_OPTIONS = [
  ["x", "X / Twitter"],
  ["threads", "Threads"],
  ["instagram", "Instagram"],
  ["tiktok", "TikTok"],
  ["linkedin", "LinkedIn"],
  ["facebook", "Facebook"],
] as const

export type PlatformKey = (typeof PLATFORM_OPTIONS)[number][0]

/** Published caption limits, kept in one place for the counter and its table. */
export const PLATFORM_LIMITS: Readonly<Record<PlatformKey, number>> = {
  x: 280,
  threads: 500,
  instagram: 2_200,
  tiktok: 2_200,
  linkedin: 3_000,
  facebook: 63_206,
}

export const PLATFORM_LABELS: Readonly<Record<PlatformKey, string>> = {
  x: "X / Twitter",
  threads: "Threads",
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  facebook: "Facebook",
}

/**
 * One implementation for the four social copy helpers. The caption modes share
 * the same tidying pass; hashtags and the counter branch from `mode`, so a
 * preset can lock its behaviour without duplicating the field set.
 */
export const meta = defineMeta({
  id: "social-text",
  kind: "compute",
  layout: "split-text",
  icon: "type",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("Post text", CAPTION_SAMPLE, {
      primary: true,
      multiline: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Paste a caption, a topic list, or the post you want to count",
    }),
    mode: F.choice(
      "Mode",
      "caption",
      [
        ["caption", "Caption"],
        ["hashtags", "Hashtags"],
        ["counter", "Count"],
      ],
      { control: "segmented" },
    ),
    wrapAt: F.number("Wrap at", 0, {
      min: 0,
      max: 500,
      step: 1,
      unit: "chars",
      visibleWhen: { field: "mode", is: ["caption"] },
      hint: "0 keeps the existing line breaks. A positive number reflows each paragraph.",
    }),
    hashtagStyle: F.choice(
      "Hashtag style",
      "camel",
      [
        ["camel", "CamelCase"],
        ["lower", "lowercase"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["hashtags"] } },
    ),
    platform: F.choice("Platform", "x", PLATFORM_OPTIONS, {
      control: "select",
      visibleWhen: { field: "mode", is: ["counter"] },
    }),
  },
  presets: [
    {
      slug: "caption-formatter",
      name: "Caption Formatter",
      description:
        "Tidy a social caption: collapse stray spaces, fix punctuation spacing and keep its paragraphs.",
      category: "social",
      alsoIn: [],
      keywords: ["caption formatter", "format caption", "social caption", "clean up caption"],
      defaults: { text: CAPTION_SAMPLE, mode: "caption", wrapAt: 0 },
      locked: { mode: "caption", wrapAt: 0 },
      copy: {
        example: "“shop,  and delivery .” → “shop, and delivery.”",
        howTo: [
          "Paste a caption or drop a text file",
          "The formatter trims each line, collapses repeated spaces and fixes spacing before punctuation",
          "Copy the tidied caption into your post",
        ],
        faq: [
          {
            q: "Does it change the words?",
            a: "No. Only runs of spaces, trailing spaces and spaces before punctuation change. Capitalisation and emoji stay as typed.",
          },
          {
            q: "Are paragraph breaks kept?",
            a: "Yes. Single line breaks and blank lines stay where they are, so a caption with several paragraphs keeps its shape.",
          },
        ],
      },
    },
    {
      slug: "hashtag-formatter",
      name: "Hashtag Formatter",
      description:
        "Turn a topic list into clean, deduplicated hashtags in camel case or lowercase.",
      category: "social",
      alsoIn: [],
      keywords: ["hashtag formatter", "hashtag generator", "format hashtags", "camel case hashtag"],
      defaults: { text: HASHTAG_SAMPLE, mode: "hashtags", hashtagStyle: "camel" },
      locked: { mode: "hashtags" },
      copy: {
        example: "small business, local shop → #SmallBusiness #LocalShop",
        howTo: [
          "Paste topics separated by commas, lines or spaces",
          "Choose CamelCase or lowercase",
          "Copy the unique hashtags into your post",
        ],
        faq: [
          {
            q: "What separates the topics?",
            a: "Commas, semicolons and line breaks separate phrases, so “small business, local shop” becomes two tags. A plain space-separated list becomes one tag per word.",
          },
          {
            q: "What happens to duplicates?",
            a: "Repeated tags are removed without regard to case, so #Shop and #shop appear once.",
          },
        ],
      },
    },
    {
      slug: "line-break-formatter",
      name: "Line Break Formatter",
      description:
        "Reflow a caption into short lines at the width you choose, ready for a post or a bio.",
      category: "social",
      alsoIn: [],
      keywords: [
        "line break formatter",
        "caption line breaks",
        "reflow caption",
        "wrap social post",
      ],
      defaults: { text: CAPTION_SAMPLE, mode: "caption", wrapAt: 60 },
      locked: { mode: "caption" },
      copy: {
        example: "A 400-character paragraph → lines of at most 60 characters",
        howTo: [
          "Paste the caption you want to reflow",
          "Set the line width in characters",
          "Copy the wrapped lines; each paragraph is wrapped separately",
        ],
        faq: [
          {
            q: "Does it cut words in half?",
            a: "No. It moves whole words to the next line. A single word longer than the width stays on its own line.",
          },
          {
            q: "Can I keep my own line breaks?",
            a: "Set Wrap at to 0. Existing line breaks are then trimmed and kept rather than reflowed.",
          },
        ],
      },
    },
    {
      slug: "social-character-counter",
      name: "Social Character Counter",
      description:
        "Count characters, words, hashtags and mentions against the limit of a social network.",
      category: "social",
      alsoIn: [],
      keywords: [
        "character counter",
        "twitter character count",
        "social post length",
        "caption counter",
      ],
      defaults: { text: COUNTER_SAMPLE, mode: "counter", platform: "x" },
      locked: { mode: "counter" },
      copy: {
        example: "A 61-character post → 61 / 280 on X",
        howTo: [
          "Paste the post you are writing",
          "Pick the network whose limit you need",
          "Read the character, word, hashtag and mention counts",
        ],
        faq: [
          {
            q: "How are characters counted?",
            a: "One Unicode code point is one character, so an emoji counts once rather than as two UTF-16 units. Combining marks may still count separately.",
          },
          {
            q: "Which limits are shown?",
            a: "The limit table uses published caption limits for X, Threads, Instagram, TikTok, LinkedIn and Facebook. Networks can change them, so treat the table as a guide.",
          },
        ],
      },
    },
  ],
})
