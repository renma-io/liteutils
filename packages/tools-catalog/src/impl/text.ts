import { Effect, Stream } from "effect"
import type { ToolModule } from "../index.ts"
import { completed, notImplemented, textArtifact } from "./_shared.ts"

const countWords = (text: string): { words: number; characters: number; sentences: number } => {
  const trimmed = text.trim()
  const words = trimmed.length === 0 ? 0 : trimmed.split(/\s+/u).length
  const sentences = trimmed.length === 0 ? 0 : trimmed.split(/[.!?]+/u).filter(Boolean).length
  return { words, characters: text.length, sentences }
}

const wordCount: ToolModule = {
  slug: "word-count",
  run: ({ text }) =>
    Stream.fromEffect(
      Effect.sync(() => {
        const stats = countWords(text)
        const output = JSON.stringify(stats, null, 2)
        return completed(100, "Counted text", [
          textArtifact("word-count-output", "counts.json", "application/json", output),
        ])
      }),
    ).pipe(Stream.flatMap((events) => Stream.fromIterable(events))),
}

const markdownPreview: ToolModule = {
  slug: "markdown-preview",
  run: () => notImplemented("markdown-preview", "text"),
}

const flashcards: ToolModule = {
  slug: "flashcards",
  run: () => notImplemented("flashcards", "text"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "word-count": wordCount,
  "markdown-preview": markdownPreview,
  flashcards,
}
