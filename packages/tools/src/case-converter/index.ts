import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * Word helpers copied from the frozen legacy text implementation
 * (`packages/tools-catalog/src/impl/text.ts`) so the port keeps the old case
 * behaviour, including accent folding and the word split used by the stats.
 */
const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

const wordList = (text: string): ReadonlyArray<string> => text.match(WORD_PATTERN) ?? []

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

const asciiFold = (value: string): string => {
  const replacements: ReadonlyArray<readonly [RegExp, string]> = [
    [/ß/g, "ss"],
    [/Æ/g, "AE"],
    [/æ/g, "ae"],
    [/Œ/g, "OE"],
    [/œ/g, "oe"],
    [/Ø/g, "O"],
    [/ø/g, "o"],
    [/Ł/g, "L"],
    [/ł/g, "l"],
    [/Đ/g, "D"],
    [/đ/g, "d"],
    [/Ð/g, "D"],
    [/ð/g, "d"],
    [/Þ/g, "Th"],
    [/þ/g, "th"],
  ]
  let folded = value
  for (const [pattern, replacement] of replacements) {
    folded = folded.replace(pattern, replacement)
  }
  return folded.normalize("NFKD").replace(/\p{M}/gu, "")
}

const capitalizeWord = (word: string): string => {
  const characters = Array.from(word)
  const first = characters[0]
  return first === undefined ? word : first.toLocaleUpperCase() + characters.slice(1).join("")
}

const titleCase = (value: string): string =>
  value.replace(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu, (word) =>
    capitalizeWord(word.toLocaleLowerCase()),
  )

const sentenceCase = (value: string): string =>
  value
    .toLocaleLowerCase()
    .replace(
      /(^|[.!?…]["'”’)]?\s+|\n+)(\p{L})/gu,
      (_match: string, lead: string, letter: string) => `${lead}${letter.toLocaleUpperCase()}`,
    )

const codeWords = (value: string): ReadonlyArray<string> =>
  asciiFold(value)
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/['’]/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .map((word) => word.toLocaleLowerCase())

const codeCase = (value: string, mode: string): string => {
  const words = codeWords(value)
  switch (mode) {
    case "camel":
      return words.map((word, index) => (index === 0 ? word : capitalizeWord(word))).join("")
    case "snake":
      return words.join("_")
    case "kebab":
      return words.join("-")
    case "constant":
      return words.map((word) => word.toLocaleUpperCase()).join("_")
    default:
      return words.join("")
  }
}

const convert = (value: string, mode: string): string => {
  switch (mode) {
    case "upper":
      return value.toLocaleUpperCase()
    case "lower":
      return value.toLocaleLowerCase()
    case "sentence":
      return sentenceCase(value)
    case "camel":
    case "snake":
    case "kebab":
    case "constant":
      return codeCase(value, mode)
    default:
      return titleCase(value)
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const output = convert(values.text, values.mode)
    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Words", String(wordList(output).length)],
          ["Characters", String(graphemes(output).length)],
        ]),
      ],
    }
  },
})
