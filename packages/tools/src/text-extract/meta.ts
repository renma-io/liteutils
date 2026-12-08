import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "Ada Lovelace <ada@example.com> and Grace Hopper <grace@navy.mil>.",
  "#math #computing @ada @grace",
  "Call +1 (555) 010-2030 or 555.019.2040.",
  "Budget: 12, 3.5 and -7.",
  "Docs: https://example.com/a?b=1 and www.example.org.",
].join("\n")

const MODE_OPTIONS = [
  ["emails", "Email addresses"],
  ["hashtags", "Hashtags"],
  ["mentions", "Mentions"],
  ["numbers", "Numbers"],
  ["phones", "Phone numbers"],
  ["urls", "URLs"],
] as const

/**
 * Six inventory pages that share one scanner. Each preset locks its mode and
 * keeps the same text field, dedupe switch and sort switch; the marker switch
 * is only visible for hashtags and mentions. The output is one item per line,
 * so a recipe can pass it straight into a list tool.
 */
export const meta = defineMeta({
  id: "text-extract",
  kind: "compute",
  layout: "split-text",
  icon: "search",
  output: "text",
  accepts: ["text", "markdown", "csv"],
  fields: {
    mode: F.choice("Find", "emails", MODE_OPTIONS, {
      control: "select",
      hint: "Each page locks one kind of match; the shared scanner does the rest.",
    }),
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".markdown", ".csv"],
      placeholder: "Type or paste text, or drop a .txt, .md or .csv file",
    }),
    unique: F.toggle("Remove duplicates", true, {
      hint: "Keep the first occurrence of each value.",
    }),
    sort: F.toggle("Sort the results", false, {
      hint: "Natural order, so address 2 comes before address 10.",
    }),
    includeMarker: F.toggle("Keep the @ or #", true, {
      visibleWhen: { field: "mode", is: ["hashtags", "mentions"] },
      hint: "Turn this off when you only need the bare name.",
    }),
  },
  presets: [
    {
      slug: "extract-emails",
      name: "Extract Emails",
      description:
        "Pull every email address out of pasted text, one per line, with duplicates removed.",
      category: "text",
      alsoIn: [],
      keywords: ["extract emails", "email extractor", "find email addresses", "email list"],
      locked: { mode: "emails" },
      defaults: { mode: "emails", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "Ada <ada@example.com> and Grace <grace@navy.mil> → two addresses",
        howTo: [
          "Paste text or drop a .txt, .md or .csv file",
          "Leave dedupe on to collapse repeated addresses",
          "Copy the one-per-line list",
        ],
        faq: [
          {
            q: "Does it find addresses inside angle brackets?",
            a: "Yes. The scanner picks the address out of display names such as Ada <ada@example.com>; the name and brackets are not included.",
          },
          {
            q: "Are uppercase and lowercase letters treated as different?",
            a: "The scanner preserves the address as written. Dedupe compares exact text, so Ada@Example.com and ada@example.com appear as separate lines. Lowercase the list after extraction if you need case-insensitive uniqueness.",
          },
        ],
      },
    },
    {
      slug: "extract-hashtags",
      name: "Extract Hashtags",
      description: "Collect every hashtag from a post or notes, with an option to drop the # sign.",
      category: "text",
      alsoIn: [],
      keywords: ["extract hashtags", "hashtag finder", "hashtag extractor", "find tags"],
      locked: { mode: "hashtags" },
      defaults: { mode: "hashtags", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "#math #computing #math → #math and #computing",
        howTo: [
          "Paste the post or notes, or drop a text file",
          "Turn off Keep the @ or # when you need bare tag names",
          "Copy or sort the list",
        ],
        faq: [
          {
            q: "Does it match a # in the middle of a word?",
            a: "No. A hashtag must start at the beginning of the text or after a space or punctuation; C# and issue#4 are not treated as hashtags.",
          },
          {
            q: "Are numbers and underscores allowed in a tag?",
            a: "Yes. Letters, numbers and underscores are kept, so #2026_plans is one hashtag. Emoji and punctuation end the tag.",
          },
        ],
      },
    },
    {
      slug: "extract-mentions",
      name: "Extract Mentions",
      description:
        "List every @mention in a thread, with an option to remove the @ before each name.",
      category: "text",
      alsoIn: [],
      keywords: ["extract mentions", "mention finder", "at mentions", "username extractor"],
      locked: { mode: "mentions" },
      defaults: { mode: "mentions", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "Thanks @ada and @grace; @ada again → @ada and @grace",
        howTo: [
          "Paste the conversation, or drop a text file",
          "Keep or remove the @ marker, then dedupe or sort",
          "Copy the names into your reply or list",
        ],
        faq: [
          {
            q: "Will it match the @ in an email address?",
            a: "No. The @ must come after a space or punctuation, not after a letter or number, so the @ inside ada@example.com is ignored.",
          },
          {
            q: "Does it understand platform-specific rules?",
            a: "It uses a permissive letters, numbers and underscores rule. A platform that allows dots or other symbols in handles may need its list checked by hand.",
          },
        ],
      },
    },
    {
      slug: "extract-numbers",
      name: "Extract Numbers",
      description:
        "Find every integer, decimal and thousands-separated number in text and keep them in order.",
      category: "text",
      alsoIn: [],
      keywords: ["extract numbers", "number extractor", "find numbers in text", "pull digits"],
      locked: { mode: "numbers" },
      defaults: { mode: "numbers", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "12 apples, 3.5 kg and -7° → 12, 3.5 and -7",
        howTo: [
          "Paste the text or drop a file",
          "Choose whether repeated values should collapse and whether to sort",
          "Copy the one-per-line numbers",
        ],
        faq: [
          {
            q: "Does 1,200 count as one number?",
            a: "Yes when the comma groups three digits, as in 1,200 or 12,345,678. A comma that separates two values, as in 1, 2, stays two numbers.",
          },
          {
            q: "What about numbers inside words or addresses?",
            a: "The scanner takes the digit run it finds, so a version such as v2.1 gives 2.1 and a page reference gives its digits. Review the list when the surrounding text mixes words with measurements.",
          },
        ],
      },
    },
    {
      slug: "extract-phone-numbers",
      name: "Extract Phone Numbers",
      description:
        "Pull phone numbers with brackets, spaces, dots or dashes, keeping the formatting as written.",
      category: "text",
      alsoIn: [],
      keywords: [
        "extract phone numbers",
        "phone number extractor",
        "find phone numbers",
        "contact list",
      ],
      locked: { mode: "phones" },
      defaults: { mode: "phones", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "Call +1 (555) 010-2030 or 555.019.2040 → both numbers, punctuation kept",
        howTo: [
          "Paste the text or drop a contact list",
          "Keep dedupe on to collapse a number repeated in several lines",
          "Copy the numbers exactly as they appeared",
        ],
        faq: [
          {
            q: "Does it check that a number is real?",
            a: "No. It applies a shape check of 7 to 15 digits and common separators, which catches international and local formats but cannot know whether a line is connected.",
          },
          {
            q: "Why did a short code appear in the list?",
            a: "Seven digits is the minimum, so a local number without an area code is included. A short code or a date with enough digits can also match; remove it from the extracted list.",
          },
        ],
      },
    },
    {
      slug: "extract-urls",
      name: "Extract URLs",
      description:
        "Collect http, https and www links from text, with trailing punctuation removed.",
      category: "text",
      alsoIn: [],
      keywords: ["extract urls", "url extractor", "find links", "pull links from text"],
      locked: { mode: "urls" },
      defaults: { mode: "urls", unique: true, sort: false, includeMarker: true },
      copy: {
        example: "Docs: https://example.com/a?b=1 and www.example.org. → two clean links",
        howTo: [
          "Paste the text or drop a file",
          "Leave dedupe on when the same link repeats",
          "Copy or sort the one-per-line links",
        ],
        faq: [
          {
            q: "Are bare domains like example.com found?",
            a: "Only when they start with www. as the sample shows. A bare domain is too easy to confuse with a filename or a sentence, so add https:// or www. to make it a link.",
          },
          {
            q: "Why was a closing bracket removed?",
            a: "Trailing sentence punctuation and closing brackets are stripped so Markdown and prose links come out clean. A bracket that belongs to the URL path is kept when it is followed by more URL characters.",
          },
        ],
      },
    },
  ],
})
