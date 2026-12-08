import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  times: "×",
  divide: "÷",
  plusmn: "±",
  deg: "°",
  micro: "µ",
  para: "¶",
  sect: "§",
  middot: "·",
  bull: "•",
  prime: "′",
  Prime: "″",
  frasl: "⁄",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  curren: "¤",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  harr: "↔",
  hearts: "♥",
  spades: "♠",
  clubs: "♣",
  diams: "♦",
  agrave: "à",
  aacute: "á",
  acirc: "â",
  atilde: "ã",
  auml: "ä",
  aring: "å",
  aelig: "æ",
  ccedil: "ç",
  egrave: "è",
  eacute: "é",
  ecirc: "ê",
  euml: "ë",
  igrave: "ì",
  iacute: "í",
  icirc: "î",
  iuml: "ï",
  ntilde: "ñ",
  ograve: "ò",
  oacute: "ó",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",
  oslash: "ø",
  ugrave: "ù",
  uacute: "ú",
  ucirc: "û",
  uuml: "ü",
  yacute: "ý",
  yuml: "ÿ",
  szlig: "ß",
  Agrave: "À",
  Aacute: "Á",
  Acirc: "Â",
  Atilde: "Ã",
  Auml: "Ä",
  Aring: "Å",
  AElig: "Æ",
  Ccedil: "Ç",
  Egrave: "È",
  Eacute: "É",
  Ecirc: "Ê",
  Euml: "Ë",
  Igrave: "Ì",
  Iacute: "Í",
  Icirc: "Î",
  Iuml: "Ï",
  Ntilde: "Ñ",
  Ograve: "Ò",
  Oacute: "Ó",
  Ocirc: "Ô",
  Otilde: "Õ",
  Ouml: "Ö",
  Oslash: "Ø",
  Ugrave: "Ù",
  Uacute: "Ú",
  Ucirc: "Û",
  Uuml: "Ü",
  Yacute: "Ý",
}

const BY_LOWER = new Map(
  Object.entries(NAMED)
    .filter(([name]) => name === name.toLowerCase())
    .map(([name, value]) => [name, value]),
)

const ENCODE_MAP: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

const MARKUP_CHARACTERS = new Set(Object.keys(ENCODE_MAP))
const MINIMAL_CHARACTERS = new Set(["&", "<", ">"])

interface DecodeResult {
  readonly text: string
  readonly references: number
  readonly unknown: number
}

const decodeReference = (body: string): string | undefined => {
  if (body.startsWith("#")) {
    const hex = body[1] === "x" || body[1] === "X"
    const digits = hex ? body.slice(2) : body.slice(1)
    if (digits.length === 0 || (hex && !/^[0-9a-f]+$/iu.test(digits))) return undefined
    if (!hex && !/^[0-9]+$/u.test(digits)) return undefined
    const code = Number.parseInt(digits, hex ? 16 : 10)
    if (
      !Number.isInteger(code) ||
      code <= 0 ||
      code > 0x10ffff ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return undefined
    }
    return String.fromCodePoint(code)
  }
  return NAMED[body] ?? BY_LOWER.get(body.toLowerCase())
}

const decode = (text: string): DecodeResult => {
  let references = 0
  let unknown = 0
  const decoded = text.replace(
    /&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/giu,
    (match: string, body: string): string => {
      const value = decodeReference(body)
      if (value === undefined) {
        unknown += 1
        return match
      }
      references += 1
      return value
    },
  )
  return { text: decoded, references, unknown }
}

const encode = (
  text: string,
  set: "markup" | "minimal" | "aggressive",
): { readonly text: string; readonly changed: number; readonly numeric: number } => {
  const characters = set === "minimal" ? MINIMAL_CHARACTERS : MARKUP_CHARACTERS
  let changed = 0
  let numeric = 0
  let output = ""
  for (const character of Array.from(text)) {
    const replacement = ENCODE_MAP[character]
    if (replacement !== undefined && characters.has(character)) {
      output += replacement
      changed += 1
      continue
    }
    if (set === "aggressive" && (character.codePointAt(0) ?? 0) > 0x7f) {
      output += `&#x${(character.codePointAt(0) ?? 0).toString(16).toUpperCase()};`
      changed += 1
      numeric += 1
      continue
    }
    output += character
  }
  return { text: output, changed, numeric }
}

const emptyNotice = (dir: "encode" | "decode"): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [
    B.notice(
      "error",
      dir === "encode" ? "Add text to encode." : "Add text to decode.",
      "Paste a string, or drop an .html, .txt or .md file.",
    ),
  ],
})

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) return emptyNotice(values.dir)
    const inputCharacters = Array.from(values.text).length
    const nonAscii = Array.from(values.text).filter(
      (character) => (character.codePointAt(0) ?? 0) > 0x7f,
    ).length

    if (values.dir === "encode") {
      const encoded = encode(values.text, values.encodeSet)
      const outputCharacters = Array.from(encoded.text).length
      const fileName = "encoded.html"
      return {
        primaryText: encoded.text,
        blocks: [
          B.code("html", encoded.text, { fileName }),
          B.stats([
            ["Characters", String(inputCharacters)],
            ["Changed", String(encoded.changed)],
            ["Numeric references", String(encoded.numeric)],
            ["Non-ASCII left", String(nonAscii - encoded.numeric)],
            ["Output characters", String(outputCharacters)],
            [
              "Set",
              values.encodeSet === "minimal"
                ? "Only & < >"
                : values.encodeSet === "aggressive"
                  ? "Markup five + non-ASCII"
                  : "Markup five",
            ],
          ]),
          B.notice(
            "info",
            "Escaping is not sanitising.",
            "The output is safe to place as text, but links, styles and attribute values still need their own validation. Decode it again with the HTML Decoder when you need the original characters.",
          ),
        ],
      }
    }

    const decoded = decode(values.text)
    return {
      primaryText: decoded.text,
      blocks: [
        B.code("text", decoded.text, { fileName: "decoded.txt" }),
        B.stats([
          ["References decoded", String(decoded.references)],
          ["Unknown left alone", String(decoded.unknown)],
          ["Input characters", String(inputCharacters)],
          ["Output characters", String(Array.from(decoded.text).length)],
          ["Non-ASCII", String(nonAscii)],
        ]),
        ...(decoded.unknown > 0
          ? [
              B.notice(
                "warn",
                "Some references were not recognised.",
                "Unknown names stay exactly as typed. Check the spelling or use a numeric reference; numeric references are always decoded when the code point is valid.",
              ),
            ]
          : []),
      ],
    }
  },
})
