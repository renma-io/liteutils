import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

interface Flashcard {
  readonly question: string
  readonly answer: string
}

const parseCards = (
  text: string,
  rawSeparator: string,
): {
  readonly cards: ReadonlyArray<Flashcard>
  readonly skipped: number
  readonly lines: number
} => {
  const separator = rawSeparator.length === 0 ? "|" : rawSeparator
  const lines = text
    .split(/\r?\n/gu)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const cards: Array<Flashcard> = []
  for (const line of lines) {
    const splitAt = line.indexOf(separator)
    if (splitAt === -1) continue
    const question = line.slice(0, splitAt).trim()
    const answer = line.slice(splitAt + separator.length).trim()
    if (question.length === 0) continue
    cards.push({ question, answer })
  }
  return { cards, skipped: lines.length - cards.length, lines: lines.length }
}

/** Copied from the frozen legacy preview, including the middle-dot note. */
const previewOf = (cards: ReadonlyArray<Flashcard>, skipped: number): string => {
  const preview = cards
    .map((card, index) => `${index + 1}. ${card.question}\n   ${card.answer || "—"}`)
    .join("\n\n")
  const note = skipped > 0 ? ` · ${skipped} line${skipped === 1 ? "" : "s"} skipped` : ""
  return [
    `Deck preview: ${cards.length} card${cards.length === 1 ? "" : "s"}${note}`,
    "",
    preview,
    "",
    "Preview only. Copy the cards if you want to keep them.",
  ].join("\n")
}

export default defineCompute(meta, {
  compute: (values) => {
    const { cards, skipped, lines } = parseCards(values.text, values.separator)
    if (cards.length === 0) {
      const message = "Add one card per line as: question | answer"
      return {
        primaryText: message,
        blocks: [
          B.text(message),
          B.stats([
            ["Cards", "0"],
            ["Lines", String(lines)],
            ["Skipped", String(skipped)],
          ]),
        ],
      }
    }

    const primaryText = previewOf(cards, skipped)
    return {
      primaryText,
      blocks: [
        B.table(
          [{ label: "#", align: "end" }, { label: "Question" }, { label: "Answer" }],
          cards.map((card, index) => [String(index + 1), card.question, card.answer || "—"]),
          { title: "Study deck" },
        ),
        B.stats([
          ["Cards", String(cards.length)],
          ["Lines", String(lines)],
          ["Skipped", String(skipped)],
        ]),
        B.code("text", primaryText, { fileName: "study-cards.txt" }),
      ],
    }
  },
})
