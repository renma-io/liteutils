import { Layer, Stream } from "effect"
import { ToolNotImplementedError } from "@liteutils/domain"
import * as BrowserSignals from "../BrowserSignals.ts"
import * as ClipboardService from "../ClipboardService.ts"
import * as FileWorkspace from "../FileWorkspace.ts"
import * as MagicSniffer from "../MagicSniffer.ts"
import * as SnapshotStore from "../SnapshotStore.ts"
import * as ToolExecutor from "../ToolExecutor.ts"
import * as ToolMatcher from "../ToolMatcher.ts"
import * as WasmLoader from "../WasmLoader.ts"
import * as WorkerPool from "../WorkerPool.ts"

/**
 * The server renderer must never touch Web Workers, OPFS, IndexedDB or
 * navigator.onLine. Every capability is replaced with a typed, synchronous
 * no-op so a prerender of many routes cannot stall on a browser API.
 */
export const PrerenderStatic = Layer.mergeAll(
  FileWorkspace.staticLayer,
  MagicSniffer.staticLayer,
  WorkerPool.staticLayer,
  SnapshotStore.staticLayer,
  ClipboardService.staticLayer,
  WasmLoader.staticLayer,
  BrowserSignals.staticLayer,
  ToolMatcher.staticLayer,
  ToolExecutor.layer((input) =>
    Stream.fail(
      new ToolNotImplementedError({
        toolSlug: input.toolSlug,
        engineId: input.engineId,
      }),
    ),
  ),
)
