import { F, defineMeta } from "@liteutils/toolkit"
import { DIRECTIONS, DIRECTION_LABELS, STYLE_IDS, STYLE_LABELS, type Direction } from "./styles.ts"

const SAMPLE = "Hello, world!"
const PLAIN_SAMPLE = "𝐅𝐚𝐧𝐜𝐲 𝐭𝐞𝐱𝐭"

const STYLE_OPTIONS = STYLE_IDS.map((style) => [style, STYLE_LABELS[style]] as const)
const DIRECTION_OPTIONS = DIRECTIONS.map(
  (direction) => [direction, DIRECTION_LABELS[direction]] as const,
) satisfies ReadonlyArray<readonly [Direction, string]>

/**
 * One compute implementation serves the nine inventory pages. Seven narrow
 * presets lock and hide the style; Fancy Text Generator leaves style and
 * direction editable; Fancy Text to Plain Text locks plain direction so the
 * page opens on the cleanup path.
 */
export const meta = defineMeta({
  id: "fancy-text",
  kind: "compute",
  layout: "split-text",
  icon: "type",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      acceptFiles: [".txt"],
      placeholder: "Type or paste text, or drop a .txt file",
    }),
    style: F.choice("Style", "bold", STYLE_OPTIONS, {
      control: "chips",
      visibleWhen: { field: "dir", is: ["fancy"] },
      hint: "Only ASCII letters and digits change; emoji, punctuation and other scripts stay as written.",
    }),
    dir: F.choice("Direction", "fancy", DIRECTION_OPTIONS, {
      control: "segmented",
      hint: "Plain removes Unicode styling, combining strikethrough marks and upside-down reversal.",
    }),
  },
  presets: [
    {
      slug: "bold-text-generator",
      name: "Bold Text Generator",
      description:
        "Turn plain text into bold Unicode letters and digits that stay bold when pasted anywhere.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "bold text",
        "bold font generator",
        "bold letters",
        "unicode bold",
        "copy bold text",
      ],
      defaults: { text: SAMPLE },
      locked: { style: "bold" },
      copy: {
        example: "Hello, world! → 𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!",
        howTo: [
          "Paste or type the words you want in bold",
          "The bold Unicode letters update as you type",
          "Copy the styled text into a post, bio or message",
        ],
        faq: [
          {
            q: "Will the bold text paste into social media?",
            a: "Yes. The output is ordinary Unicode text, not an image or a loaded font, so it pastes into most apps that accept Unicode.",
          },
          {
            q: "Does bold styling change the original words?",
            a: "No. Letters and digits are swapped for their mathematical bold equivalents; punctuation, emoji and other scripts pass through untouched.",
          },
        ],
      },
    },
    {
      slug: "bubble-text",
      name: "Bubble Text",
      description:
        "Wrap letters and numbers in circled bubbles for playful bios, captions and usernames.",
      category: "text",
      alsoIn: ["social"],
      keywords: ["bubble text", "circled letters", "bubble letters", "fancy text", "social bio"],
      defaults: { text: "Hello 2026" },
      locked: { style: "circled" },
      copy: {
        example: "Hello → Ⓗⓔⓛⓛⓞ",
        howTo: [
          "Type the word or caption you want to decorate",
          "Each letter and digit becomes a circled character",
          "Copy the result into your profile, caption or comment",
        ],
        faq: [
          {
            q: "Does every character have a bubble form?",
            a: "Letters and digits do. Spaces, punctuation and emoji stay as they are because Unicode has no bubbled version of them.",
          },
          {
            q: "Can I use bubble text in a username?",
            a: "Most apps accept it, but some games and strict username fields only allow plain A–Z and 0–9. Check the field before saving.",
          },
        ],
      },
    },
    {
      slug: "cursive-text-generator",
      name: "Cursive Text Generator",
      description:
        "Write text in elegant Unicode script letters for invitations, captions and social profiles.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "cursive text",
        "script font",
        "fancy cursive",
        "cursive generator",
        "unicode script",
      ],
      defaults: { text: "Hello" },
      locked: { style: "script" },
      copy: {
        example: "Hello → ℋℯ𝓁𝓁ℴ",
        howTo: [
          "Paste the name, title or message you want in script",
          "Pick your words while the cursive preview updates",
          "Copy the script text into the place that accepts plain text",
        ],
        faq: [
          {
            q: "Is this a real cursive font?",
            a: "No. The characters are Unicode script symbols, so they look cursive without loading a font file or asking a server for one.",
          },
          {
            q: "Why do some cursive letters look different?",
            a: "A few script capitals and lowercase letters use older letterlike glyphs to fill gaps in Unicode; they are chosen to match the rest of the alphabet.",
          },
        ],
      },
    },
    {
      slug: "fancy-text-generator",
      name: "Fancy Text Generator",
      description:
        "Preview bold, italic, script, bubble, small caps and flipped styles, then copy the one you like.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "fancy text",
        "fancy text generator",
        "stylish text",
        "cool fonts",
        "unicode text",
      ],
      defaults: { text: SAMPLE },
      copy: {
        example: "Hello → 𝐇𝐞𝐥𝐥𝐨 · ℋℯ𝓁𝓁ℴ · Ⓗⓔⓛⓛⓞ",
        howTo: [
          "Paste the text you want to decorate",
          "Pick a style; the preview updates instantly",
          "Switch Direction to Plain to strip a style back to ordinary letters",
        ],
        faq: [
          {
            q: "Which fancy style should I use?",
            a: "Bold and italic stay readable at small sizes, script suits short headings, and bubble or upside-down text works best as a playful accent.",
          },
          {
            q: "Does the generator upload my text?",
            a: "No. Every mapping is local Unicode arithmetic in this tab, and the page never calls a font service or a conversion API.",
          },
        ],
      },
    },
    {
      slug: "fancy-to-plain-text",
      name: "Fancy Text to Plain Text",
      description:
        "Turn fancy Unicode letters, bubble text, small caps and strikethrough back into plain text.",
      category: "text",
      keywords: [
        "fancy text to plain",
        "remove fancy text",
        "unicode to text",
        "plain text converter",
        "strip formatting",
      ],
      defaults: { text: PLAIN_SAMPLE },
      locked: { dir: "plain" },
      copy: {
        example: "𝐅𝐚𝐧𝐜𝐲 𝐭𝐞𝐱𝐭 → Fancy text",
        howTo: [
          "Paste styled text from a post, profile or document",
          "The plain letters appear while you type",
          "Copy the cleaned text; upside-down input is detected and turned upright",
        ],
        faq: [
          {
            q: "What if my text mixes styles?",
            a: "The converter checks every character against all supported maps, so a message that mixes bold, script and bubble letters is cleaned in one pass.",
          },
          {
            q: "Does it change ordinary text?",
            a: "No. Plain letters, numbers, punctuation and emoji pass through unchanged; only recognised styling glyphs and combining strikethrough marks are removed.",
          },
        ],
      },
    },
    {
      slug: "italic-text-generator",
      name: "Italic Text Generator",
      description:
        "Slant plain text with Unicode italic letters for emphasis in posts, notes and messages.",
      category: "text",
      alsoIn: ["social"],
      keywords: ["italic text", "italic font", "slanted text", "unicode italic", "emphasis text"],
      defaults: { text: "Hello" },
      locked: { style: "italic" },
      copy: {
        example: "Hello → 𝐻𝑒𝑙𝑙𝑜",
        howTo: [
          "Enter the phrase you want to emphasise",
          "The italic Unicode letters replace A–Z as you type",
          "Copy the slanted text into a caption or message",
        ],
        faq: [
          {
            q: "Does this replace real italics?",
            a: "No. Use the app's italic button when you can; Unicode italics are for places that accept only plain text and would otherwise drop the styling.",
          },
          {
            q: "Why is the lowercase h different?",
            a: "Unicode has no italic h in the mathematical range, so it borrows the Planck constant symbol ℎ, which has the same slanted shape.",
          },
        ],
      },
    },
    {
      slug: "small-caps-text",
      name: "Small Caps Text",
      description:
        "Render text in small capital letters that look understated in headings and captions.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "small caps",
        "small capital letters",
        "tiny caps text",
        "fancy text",
        "small caps generator",
      ],
      defaults: { text: "Small Caps" },
      locked: { style: "small-caps" },
      copy: {
        example: "Small Caps → ꜱᴍᴀʟʟ ᴄᴀᴘꜱ",
        howTo: [
          "Type the heading or label you want to soften",
          "Upper and lower case both map to small capital glyphs",
          "Copy the result into a title, bio or note",
        ],
        faq: [
          {
            q: "Does small caps keep capital letters?",
            a: "No. Both cases map to the same small-cap glyphs, so headings come back in lowercase when you convert them to plain text.",
          },
          {
            q: "Are these real capital letters?",
            a: "They are Unicode small-capital characters, mostly borrowed from phonetic alphabets, rather than ordinary capitals drawn at a smaller size.",
          },
        ],
      },
    },
    {
      slug: "strikethrough-text",
      name: "Strikethrough Text",
      description:
        "Cross out words with combining strikethrough marks that survive copy and paste.",
      category: "text",
      alsoIn: ["social"],
      keywords: [
        "strikethrough text",
        "strike through",
        "crossed out text",
        "strikethrough generator",
        "unicode",
      ],
      defaults: { text: "Strikethrough" },
      locked: { style: "strikethrough" },
      copy: {
        example: "Done → D̶o̶n̶e̶",
        howTo: [
          "Paste the words you want to cross out",
          "A combining overlay mark is attached to every visible character",
          "Copy the struck-through text; line breaks stay in place",
        ],
        faq: [
          {
            q: "Will the line show in every app?",
            a: "Most text views combine the overlay with the previous character. A platform that ignores combining marks may show a small separate stroke instead.",
          },
          {
            q: "Can I remove the line later?",
            a: "Yes. Convert the text to Plain on this page, or let Fancy Text to Plain Text strip the combining marks; the original words are unchanged.",
          },
        ],
      },
    },
    {
      slug: "upside-down-text",
      name: "Upside Down Text",
      description:
        "Flip text upside down with mirrored Unicode characters and reversed letter order.",
      category: "text",
      alsoIn: ["social"],
      keywords: ["upside down text", "flip text", "mirror text", "reverse text", "funny text"],
      defaults: { text: "Hello" },
      locked: { style: "upside-down" },
      copy: {
        example: "Hello → ollǝH",
        howTo: [
          "Type the line you want to flip",
          "Each line is reversed and its letters swap to mirrored glyphs",
          "Copy the flipped text; switch to Plain to turn it upright again",
        ],
        faq: [
          {
            q: "Why is the text reversed as well as flipped?",
            a: "Turning letters upside down only reads correctly if the order is reversed too, so each line is flipped and read right to left.",
          },
          {
            q: "Can I turn it back?",
            a: "Yes. Choose Plain on this page, or paste the flipped line into Fancy Text to Plain Text, which recognises the mirrored characters and restores the order.",
          },
        ],
      },
    },
  ],
})

export const EXPECTED_PRESET_SLUGS = [
  "bold-text-generator",
  "bubble-text",
  "cursive-text-generator",
  "fancy-text-generator",
  "fancy-to-plain-text",
  "italic-text-generator",
  "small-caps-text",
  "strikethrough-text",
  "upside-down-text",
] as const
