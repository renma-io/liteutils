import { Effect, Stream } from "effect"
import { ToolExecutionError } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import { completed, textArtifact } from "./_shared.ts"

const pretty = (value: unknown, minify: boolean, indent: number): string =>
  minify ? JSON.stringify(value) : JSON.stringify(value, null, indent)

const jsonFormat: ToolModule = {
  slug: "json-format",
  run: ({ text, options }) =>
    Stream.fromEffect(
      Effect.try({
        try: () => {
          const value: unknown = JSON.parse(text)
          const minify = options["minify"] === true
          const indent = typeof options["indent"] === "number" ? options["indent"] : 2
          const output = pretty(value, minify, indent)
          return completed(100, "Formatted JSON", [
            textArtifact("json-format-output", "formatted.json", "application/json", output),
          ])
        },
        catch: (cause) =>
          new ToolExecutionError({
            toolSlug: "json-format",
            message: cause instanceof Error ? cause.message : String(cause),
          }),
      }),
    ).pipe(Stream.flatMap((events) => Stream.fromIterable(events))),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "json-format": jsonFormat,
}
