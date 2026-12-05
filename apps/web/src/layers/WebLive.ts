import { Effect, Layer, Stream } from "effect"
import { ToolNotImplementedError } from "@liteutils/domain"
import { BrowserLive, toolExecutorLayer, toolMatcherLayer } from "@liteutils/services"
import { TOOL_MANIFESTS, type ToolModule } from "@liteutils/tools-catalog"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { CopyText } from "../commands/CopyText.ts"
import {
  DeskClear,
  DeskDelete,
  DeskDownload,
  DeskEvict,
  DeskList,
  DeskPin,
  DeskPreview,
  DeskPreviewClose,
  DeskRename,
  DeskSave,
  DeskSaveArtifacts,
  DeskStageFile,
} from "../commands/Desk.ts"
import { StackRun } from "../commands/Stack.ts"
import { RecipeDelete, RecipeList, RecipeRun, RecipeSave } from "../commands/Recipe.ts"
import {
  HistoryClear,
  HistoryList,
  HistoryRecordFile,
  HistoryRecordTool,
} from "../commands/History.ts"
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
 * Shell commands need the browser capabilities; the stack and recipe
 * commands additionally need the tool executor. Building them in that order
 * keeps the layer graph explicit: capabilities → executor → commands.
 */
const ShellCommands = Layer.mergeAll(
  StageFiles.layer,
  StageSample.layer,
  CopyText.layer,
  DeskList.layer,
  DeskSave.layer,
  DeskDelete.layer,
  DeskRename.layer,
  DeskPin.layer,
  DeskClear.layer,
  DeskDownload.layer,
  DeskStageFile.layer,
  DeskSaveArtifacts.layer,
  DeskEvict.layer,
  DeskPreview.layer,
  DeskPreviewClose.layer,
  HistoryList.layer,
  HistoryRecordFile.layer,
  HistoryRecordTool.layer,
  HistoryClear.layer,
  matcherLayer,
  PwaLifecycleLive,
  executorLayer,
)

const QueueCommands = Layer.mergeAll(
  StackRun.layer,
  RecipeList.layer,
  RecipeRun.layer,
  RecipeSave.layer,
  RecipeDelete.layer,
)

export const WebLive = QueueCommands.pipe(
  Layer.provideMerge(ShellCommands),
  Layer.provideMerge(BrowserLive),
)

export type WebLiveServices = Layer.Success<typeof WebLive>
