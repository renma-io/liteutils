import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/** Copied from the frozen legacy text implementation so accented titles keep the same slug. */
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

const slugOf = (text: string, separator: "-" | "_"): string =>
  asciiFold(text)
    .toLocaleLowerCase()
    .replace(/&/gu, " and ")
    .replace(/['’]/gu, "")
    .replace(/[^a-z0-9]+/gu, separator)
    .split(separator)
    .filter((part) => part.length > 0)
    .join(separator)

export default defineCompute(meta, {
  compute: (values) => {
    const slug = slugOf(values.text, values.separator)
    if (slug.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add a title or phrase to make a slug.",
            "Letters and numbers are kept; accents are folded before the slug is built.",
          ),
        ],
      }
    }

    const words = slug.split(values.separator).filter((part) => part.length > 0)
    return {
      primaryText: slug,
      blocks: [
        B.code("text", slug, { fileName: "slug.txt" }),
        B.stats([
          ["Words", String(words.length)],
          ["Characters", String(slug.length)],
          ["Separator", values.separator === "-" ? "Hyphen" : "Underscore"],
        ]),
      ],
    }
  },
})
