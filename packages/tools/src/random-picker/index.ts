import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const secureRandomInt = (maxExclusive: number, random: () => number): number => {
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive
  for (;;) {
    const raw = Math.min(0xffffffff, Math.max(0, Math.floor(random() * 0x100000000)))
    if (raw < limit) return raw % maxExclusive
  }
}

const parseItems = (text: string): ReadonlyArray<string> => {
  const lines = text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (lines.length === 1 && (lines[0] ?? "").includes(",")) {
    return (lines[0] ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
  }
  return lines
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    const items = parseItems(values.items)
    if (items.length === 0) {
      return {
        blocks: [B.notice("error", "Add some entries.", "Add at least one item, one per line.")],
      }
    }
    if (!Number.isInteger(values.count)) {
      return {
        blocks: [
          B.notice("error", "Check the winners.", "The number of winners must be a whole number."),
        ],
      }
    }
    const count = Math.max(1, Math.trunc(values.count))
    if (count > items.length) {
      return {
        blocks: [
          B.notice(
            "error",
            "Too many winners.",
            `Pick at most ${items.length} winner${items.length === 1 ? "" : "s"}.`,
          ),
        ],
      }
    }

    const shuffled = [...items]
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = secureRandomInt(index + 1, ctx.random)
      const current = shuffled[index] ?? ""
      shuffled[index] = shuffled[swapIndex] ?? ""
      shuffled[swapIndex] = current
    }

    const winners = shuffled.slice(0, count)
    const showOrder = values.showOrder || count >= items.length
    const result = `${items.length} entered · ${count} picked with secure random values`

    return {
      primaryText: winners.join("\n"),
      blocks: [
        B.list(winners.map((winner) => ({ primary: winner }))),
        B.stats([
          ["Entered", String(items.length)],
          ["Picked", String(count)],
          ["Random source", "Browser crypto"],
        ]),
        ...(showOrder
          ? [
              B.table(
                ["#", "Entry"],
                shuffled.map((item, index) => [String(index + 1), item]),
                { title: "Shuffled order", csvName: "shuffle.csv" },
              ),
            ]
          : []),
        B.notice("info", "Picked locally.", `${result}. Nothing is sent anywhere.`),
      ],
    }
  },
})
