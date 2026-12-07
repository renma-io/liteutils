import { F, defineMeta } from "@liteutils/toolkit"
import { type Codec, type Direction, type Mode } from "./codecs.ts"

const CODEC_OPTIONS: ReadonlyArray<readonly [Codec, string]> = [
  ["decimal", "ASCII codes (decimal)"],
  ["base32", "Base32"],
  ["binary", "Binary"],
  ["codepoints", "Unicode code points"],
  ["hex", "Hexadecimal"],
  ["morse", "Morse code"],
  ["octal", "Octal"],
  ["rot13", "ROT13"],
  ["unicode-escape", "Unicode escapes"],
]

const DIRECTION_OPTIONS: ReadonlyArray<readonly [Direction, string]> = [
  ["encode", "Encode"],
  ["decode", "Decode"],
]

const MODE_OPTIONS: ReadonlyArray<readonly [Mode, string]> = [
  ["convert", "Convert"],
  ["inspect", "Inspect characters"],
]

/**
 * One implementation serves the eleven inventory pages. Every narrow preset
 * locks the `codec` and `dir` pair from the inventory, except the inspector,
 * which locks `mode: "inspect"`. The locked pair is hidden by the host, so a
 * page shows one text pane and the answer, with no codec menu to misfire.
 */
export const meta = defineMeta({
  id: "encoding-converter",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("Text", "Hello", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a text file",
    }),
    mode: F.choice("Mode", "convert", MODE_OPTIONS, {
      hint: "Inspect lists each character's code point, UTF-8 bytes and escapes.",
    }),
    codec: F.choice("Encoding", "hex", CODEC_OPTIONS, {
      visibleWhen: { field: "mode", is: ["convert"] },
    }),
    dir: F.choice("Direction", "encode", DIRECTION_OPTIONS, {
      control: "segmented",
      visibleWhen: { field: "mode", is: ["convert"] },
    }),
  },
  presets: [
    {
      slug: "ascii-converter",
      name: "Text ⇄ ASCII Codes",
      description:
        "Turn text into decimal ASCII codes and read a list of codes back as ordinary text.",
      category: "developer",
      keywords: [
        "ascii converter",
        "text to ascii",
        "ascii codes",
        "ascii decoder",
        "decimal codes",
      ],
      defaults: { text: "Hi" },
      locked: { codec: "decimal", dir: "encode" },
      copy: {
        example: "Hi → 72 105",
        howTo: [
          "Paste the text to encode, or a list of decimal codes to decode",
          "The direction is fixed on this page",
          "Copy the codes or the restored text",
        ],
        faq: [
          {
            q: "What happens to accents and emoji?",
            a: "ASCII stops at code 127. A character above that returns a notice instead of a misleading number; use the Unicode code point converter for it.",
          },
          {
            q: "Can I paste codes with commas?",
            a: "Yes. Decoding accepts spaces, commas and newlines between decimal values.",
          },
        ],
      },
    },
    {
      slug: "base32-encoder",
      name: "Base32 Encode / Decode",
      description:
        "Encode text as RFC 4648 Base32 or decode a Base32 string back to readable UTF-8 text.",
      category: "developer",
      keywords: [
        "base32 encoder",
        "base32 decoder",
        "rfc 4648",
        "base32 converter",
        "case insensitive",
      ],
      defaults: { text: "Hello" },
      locked: { codec: "base32", dir: "encode" },
      copy: {
        example: "Hello → JBSWY3DP",
        howTo: [
          "Paste plain text to encode, or a Base32 value to decode",
          "Padding is optional when decoding",
          "Copy the result; the page never uploads the value",
        ],
        faq: [
          {
            q: "Is Base32 the same as Base64?",
            a: "No. Base32 uses A–Z and 2–7, produces a longer string and is case-insensitive, which makes it easier to read aloud or type by hand.",
          },
          {
            q: "Does decoding accept lower case?",
            a: "Yes. Case is ignored when decoding, and missing padding is filled in for you.",
          },
        ],
      },
    },
    {
      slug: "binary-converter",
      name: "Text ⇄ Binary",
      description:
        "Convert text to eight-bit binary bytes and turn a binary string back into the original text.",
      category: "developer",
      keywords: [
        "text to binary",
        "binary to text",
        "binary converter",
        "binary translator",
        "8 bit",
      ],
      defaults: { text: "Hi" },
      locked: { codec: "binary", dir: "encode" },
      copy: {
        example: "Hi → 01001000 01101001",
        howTo: [
          "Paste text to make binary, or binary bytes to read",
          "Keep eight digits per byte; spaces between bytes are optional",
          "Copy the answer",
        ],
        faq: [
          {
            q: "Why do some characters need more than eight digits?",
            a: "The bytes are UTF-8. An accented letter or emoji uses several bytes, so it becomes several eight-digit groups.",
          },
          {
            q: "Can I paste binary without spaces?",
            a: "Yes, as long as the total number of bits is a multiple of eight. Spaces, commas and 0b prefixes are ignored.",
          },
        ],
      },
    },
    {
      slug: "code-point-converter",
      name: "Text ⇄ Unicode Code Points",
      description:
        "Write each Unicode character as its decimal code point, with emoji kept as one value.",
      category: "developer",
      keywords: [
        "code point converter",
        "unicode code points",
        "text to decimal",
        "codepoint decoder",
        "emoji code point",
      ],
      defaults: { text: "A😀" },
      locked: { codec: "codepoints", dir: "encode" },
      copy: {
        example: "A😀 → 65 128512",
        howTo: [
          "Paste text to list its code points, or decimal values to rebuild it",
          "Use U+… or 0x… values in the decoded input when that is easier",
          "Copy the result",
        ],
        faq: [
          {
            q: "Why is an emoji a single code point?",
            a: "Code points address characters, not UTF-16 units. An emoji above U+FFFF is one code point and still decodes back to the same character.",
          },
          {
            q: "Are surrogate code points accepted?",
            a: "No. U+D800 through U+DFFF are reserved for UTF-16 and do not name a character, so decoding returns a notice.",
          },
        ],
      },
    },
    {
      slug: "hex-decoder",
      name: "Hex Decoder",
      description:
        "Decode hexadecimal bytes, with or without spaces and 0x prefixes, into readable UTF-8 text.",
      category: "developer",
      keywords: ["hex decoder", "hex to text", "decode hex", "hexadecimal converter", "utf-8 hex"],
      defaults: { text: "48 65 6c 6c 6f" },
      locked: { codec: "hex", dir: "decode" },
      copy: {
        example: "48 65 6c 6c 6f → Hello",
        howTo: [
          "Paste hexadecimal bytes from a log, header or packet dump",
          "Spaces, commas, colons and 0x prefixes are all accepted",
          "Copy the decoded UTF-8 text",
        ],
        faq: [
          {
            q: "Can I paste hex without spaces?",
            a: "Yes. Any even number of hexadecimal digits is read as bytes, so 48656c6c6f and 48 65 6c 6c 6f are the same value.",
          },
          {
            q: "Why does some hex fail to decode?",
            a: "Hex is a byte encoding, not automatically text. Bytes that are not valid UTF-8 return a notice instead of replacing characters silently.",
          },
        ],
      },
    },
    {
      slug: "hex-encoder",
      name: "Hex Encoder",
      description:
        "Encode text as lowercase hexadecimal UTF-8 bytes separated by spaces, ready to copy.",
      category: "developer",
      keywords: ["hex encoder", "text to hex", "encode hex", "hexadecimal converter", "utf-8 hex"],
      defaults: { text: "Hi" },
      locked: { codec: "hex", dir: "encode" },
      copy: {
        example: "Hi → 48 69",
        howTo: [
          "Paste the text you want as hexadecimal",
          "Read one two-digit byte per space-separated group",
          "Copy the encoded value",
        ],
        faq: [
          {
            q: "Why does one character produce several pairs?",
            a: "The encoder writes UTF-8 bytes. Characters outside basic ASCII need two or more bytes, each shown as its own pair.",
          },
          {
            q: "Is the output upper or lower case?",
            a: "Lower case, which is the common form in headers and logs. The decoder accepts either case.",
          },
        ],
      },
    },
    {
      slug: "morse-code",
      name: "Morse Code Translator",
      description:
        "Translate text to Morse code and decode dots and dashes back into capitalised text.",
      category: "developer",
      keywords: [
        "morse code translator",
        "morse encoder",
        "morse decoder",
        "dots and dashes",
        "sos morse",
      ],
      defaults: { text: "SOS" },
      locked: { codec: "morse", dir: "encode" },
      copy: {
        example: "SOS → ... --- ...",
        howTo: [
          "Paste text to translate to Morse, or dots and dashes to read",
          "Letters are separated by one space and words by a slash",
          "Copy the translation",
        ],
        faq: [
          {
            q: "How are words separated?",
            a: "Encoded words use a slash with spaces around it. When decoding, a pipe or a run of three spaces also marks a word break.",
          },
          {
            q: "Is Morse case-sensitive?",
            a: "No. The translator accepts lower-case input and writes letters in upper case when decoding.",
          },
        ],
      },
    },
    {
      slug: "octal-converter",
      name: "Text ⇄ Octal",
      description:
        "Convert UTF-8 text to three-digit octal bytes and decode octal values back to text.",
      category: "developer",
      keywords: ["text to octal", "octal to text", "octal converter", "octal decoder", "base 8"],
      defaults: { text: "Hi" },
      locked: { codec: "octal", dir: "encode" },
      copy: {
        example: "Hi → 110 151",
        howTo: [
          "Paste text to encode, or octal bytes to decode",
          "Each encoded byte is padded to three digits",
          "Copy the result",
        ],
        faq: [
          {
            q: "Why three digits per byte?",
            a: "One byte reaches 377 in octal, so three digits hold every value and keep the byte boundaries obvious.",
          },
          {
            q: "Can I paste octal without spaces?",
            a: "Yes, when the digits are grouped in threes. A single short value such as 151 is also accepted as one byte.",
          },
        ],
      },
    },
    {
      slug: "rot13",
      name: "ROT13",
      description:
        "Apply the ROT13 letter shift to hide a spoiler or undo a shifted message in one pass.",
      category: "developer",
      keywords: ["rot13", "rot13 decoder", "caesar cipher 13", "letter shift", "spoiler text"],
      defaults: { text: "Hello, world!" },
      locked: { codec: "rot13", dir: "encode" },
      copy: {
        example: "Hello, world! → Uryyb, jbeyq!",
        howTo: [
          "Paste the message you want to shift",
          "Run ROT13 once to hide it and again to restore it",
          "Copy the shifted text",
        ],
        faq: [
          {
            q: "Is ROT13 encryption?",
            a: "No. It is a fixed letter substitution that anyone can reverse. Use Encrypt Text when the content needs a secret key.",
          },
          {
            q: "Does ROT13 change numbers or punctuation?",
            a: "No. Only the letters A–Z and a–z move; digits, spaces, punctuation and accented letters stay as written.",
          },
        ],
      },
    },
    {
      slug: "unicode-converter",
      name: "Unicode Escape Converter",
      description:
        "Escape non-ASCII text as JavaScript Unicode sequences and decode them back to letters and emoji.",
      category: "developer",
      keywords: [
        "unicode escape",
        "unicode converter",
        "javascript escape",
        "u decoder",
        "decode unicode",
      ],
      defaults: { text: "café 😀" },
      locked: { codec: "unicode-escape", dir: "encode" },
      copy: {
        example: "café 😀 → caf\\u00E9 \\uD83D\\uDE00",
        howTo: [
          "Paste text to escape, or a string containing \\u sequences to decode",
          "Ordinary ASCII stays readable; control characters and backslashes are escaped",
          "Copy the escaped or restored text",
        ],
        faq: [
          {
            q: "How are emoji written?",
            a: "They use a UTF-16 surrogate pair such as \\uD83D\\uDE00. Decoding also understands the braced form \\u{1F600}.",
          },
          {
            q: "Does it escape ordinary ASCII?",
            a: "No. Printable ASCII is left alone so the result stays readable; backslashes and control characters are escaped so a round trip is exact.",
          },
        ],
      },
    },
    {
      slug: "unicode-inspector",
      name: "Unicode Character Inspector",
      description:
        "Inspect every character's code point, UTF-8 bytes, escape sequence and UTF-16 units.",
      category: "developer",
      alsoIn: ["text"],
      keywords: [
        "unicode inspector",
        "character inspector",
        "code point lookup",
        "utf-8 bytes",
        "unicode table",
      ],
      defaults: { text: "A😀" },
      locked: { mode: "inspect" },
      copy: {
        example: "A😀 → two rows: U+0041 and U+1F600",
        howTo: [
          "Paste the text you want to inspect",
          "Read one row per code point, including its UTF-8 and UTF-16 forms",
          "Use the escape column when you need a JavaScript literal",
        ],
        faq: [
          {
            q: "Why does one emoji show one row?",
            a: "Inspection walks Unicode code points, not UTF-16 units, so a surrogate pair is reported as the single character it represents.",
          },
          {
            q: "What is a lone surrogate?",
            a: "It is half of a UTF-16 pair with no partner. The inspector marks it, reports invalid UTF-8 and warns instead of quietly replacing it.",
          },
        ],
      },
    },
  ],
})

export const EXPECTED_PRESET_SLUGS = [
  "ascii-converter",
  "base32-encoder",
  "binary-converter",
  "code-point-converter",
  "hex-decoder",
  "hex-encoder",
  "morse-code",
  "octal-converter",
  "rot13",
  "unicode-converter",
  "unicode-inspector",
] as const
