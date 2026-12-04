import { Effect, Layer, Stream } from "effect"
import { ToolNotImplementedError } from "@liteutils/domain"
import { BrowserLive, toolExecutorLayer, toolMatcherLayer } from "@liteutils/services"
import { TOOL_MANIFESTS, type ToolModule } from "@liteutils/tools-catalog"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { CopyText } from "../commands/CopyText.ts"
import { PwaLifecycleLive } from "./PwaLifecycleActor.ts"

const mimeMatches = (pattern: string, mime: string): boolean => {
  if (pattern === "*/*") return true
  if (pattern.endsWith("/*")) {
    return mime.startsWith(pattern.slice(0, -1))
  }
  return pattern.toLowerCase() === mime.toLowerCase()
}

const matcherLayer = toolMatcherLayer((mimes) =>
  Effect.sync(() => {
    const ranked = TOOL_MANIFESTS.map((tool) => {
      const score = tool.acceptMimes.reduce(
        (total, pattern) => total + (mimes.some((mime) => mimeMatches(pattern, mime)) ? 1 : 0),
        0,
      )
      return { slug: tool.slug, score }
    })
      .filter((entry) => entry.score > 0)
      .toSorted((a, b) => b.score - a.score)
    return ranked.slice(0, 6).map((entry) => entry.slug)
  }),
)

const executorLayer = toolExecutorLayer((input) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const loaded: ToolModule | undefined = yield* Effect.promise(() =>
        loadToolModule(input.toolSlug),
      )
      if (loaded === undefined) {
        return Stream.fail(
          new ToolNotImplementedError({
            toolSlug: input.toolSlug,
            engineId: input.engineId,
          }),
        )
      }
      return loaded.run(input)
    }),
  ),
)

/**
 * Everything the browser shell needs. `BrowserLive` is built once and its
 * services are shared by the PWA actor, the staged-file command, and every
 * per-tool pipeline actor the component tree provides.
 *
 * The static prerender layer provides the same capability keys, so the
 * component graph does not branch between server and client.
 */
export const WebLive = Layer.mergeAll(
  StageFiles.layer,
  StageSample.layer,
  CopyText.layer,
  PwaLifecycleLive,
  matcherLayer,
  executorLayer,
).pipe(Layer.provideMerge(BrowserLive))

export type WebLiveServices = Layer.Success<typeof WebLive>
