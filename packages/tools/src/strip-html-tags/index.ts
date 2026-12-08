import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
  laquo: "\u00AB",
  raquo: "\u00BB",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  middot: "\u00B7",
  bull: "\u2022",
}

const TAG = /<[a-z!/][^<>]*>/giu
const BLOCK_TAGS =
  /<\/?(?:address|article|aside|blockquote|div|dl|dt|dd|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)\b[^<>]*>/giu
const LIST_OPEN = /<li\b[^<>]*>/giu
const LIST_CLOSE = /<\/li\s*>/giu
const BREAK = /<br\b[^<>]*\/?>/giu

interface Decoded {
  readonly text: string
  readonly count: number
}

const decodeEntities = (text: string): Decoded => {
  let count = 0
  const output = text.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/giu, (match, body: string) => {
    if (body.startsWith("#")) {
      const hexadecimal = body[1]?.toLowerCase() === "x"
      const value = Number.parseInt(body.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10)
      if (Number.isFinite(value) && value > 0 && value <= 0x10ffff) {
        count += 1
        return String.fromCodePoint(value)
      }
      return match
    }
    const replacement = ENTITIES[body.toLowerCase()]
    if (replacement === undefined) return match
    count += 1
    return replacement
  })
  return { text: output, count }
}

export default defineCompute(meta, {
  compute: (values) => {
    let text = values.text
    if (values.dropScripts) {
      text = text
        .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/giu, "")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/giu, "")
    }
    text = text.replace(/<!--[\s\S]*?-->/gu, "")
    const tags = text.match(TAG)?.length ?? 0
    if (values.keepBreaks) {
      text = text
        .replace(BREAK, "\n")
        .replace(LIST_OPEN, "")
        .replace(LIST_CLOSE, "\n")
        .replace(BLOCK_TAGS, "\n")
    } else {
      text = text
        .replace(BREAK, " ")
        .replace(BLOCK_TAGS, " ")
        .replace(LIST_OPEN, " ")
        .replace(LIST_CLOSE, " ")
    }
    text = text.replace(TAG, "")
    const decoded = values.decodeEntities ? decodeEntities(text) : { text, count: 0 }
    text = decoded.text
    if (values.keepBreaks) {
      if (values.collapseSpaces) {
        text = text
          .replace(/[ \t]+/gu, " ")
          .replace(/ *\n */gu, "\n")
          .replace(/\n{3,}/gu, "\n\n")
      }
    } else {
      text = text.replace(/\s+/gu, " ").trim()
    }
    if (values.keepBreaks) text = text.trim()
    const characters = text.length
    return {
      primaryText: text,
      blocks: [
        B.code("text", text),
        B.stats([
          ["Tags removed", String(tags)],
          ["Entities decoded", String(decoded.count)],
          ["Characters", String(characters)],
          [
            "Lines",
            values.keepBreaks ? String(text.length === 0 ? 0 : text.split("\n").length) : "1",
          ],
        ]),
      ],
    }
  },
})
