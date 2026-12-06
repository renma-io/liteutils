import { Effect, Layer, Stream } from "effect"
import { ToolNotImplementedError } from "@liteutils/domain"
import { BrowserLive, toolExecutorLayer, toolMatcherLayer } from "@liteutils/services"
import { TOOL_MANIFESTS, type ToolModule } from "@liteutils/tools-catalog"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { CopyText } from "../commands/CopyText.ts"
import { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { suggestToolsForMimes } from "../home/matching.ts"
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
import {
  HistoryClear,
  HistoryList,
  HistoryRecordFile,
  HistoryRecordTool,
} from "../commands/History.ts"
import { PwaLifecycleLive } from "./PwaLifecycleActor.ts"

const matcherLayer = toolMatcherLayer((mimes) =>
  Effect.sync(() => [...suggestToolsForMimes(TOOL_MANIFESTS, mimes)]),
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
  DownloadSvgPng.layer,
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

/**
 * Shell commands need the browser capabilities. Recipe and stack commands
 * live with the pages that use them, so the full catalog stays out of the
 * initial load on the home and tool pages.
 */
export const WebLive = ShellCommands.pipe(Layer.provideMerge(BrowserLive))

export type WebLiveServices = Layer.Success<typeof WebLive>
