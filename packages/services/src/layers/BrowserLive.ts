import { Layer } from "effect"
import * as BrowserSignals from "../BrowserSignals.ts"
import * as ClipboardService from "../ClipboardService.ts"
import * as FileWorkspace from "../FileWorkspace.ts"
import * as MagicSniffer from "../MagicSniffer.ts"
import * as SnapshotStore from "../SnapshotStore.ts"
import * as WasmLoader from "../WasmLoader.ts"
import * as WorkerPool from "../WorkerPool.ts"

/**
 * Browser capabilities shared by the shell and every tool page. The app adds
 * the live ToolMatcher, ToolExecutor, and per-tool actor layers on top.
 */
export const BrowserLive = Layer.mergeAll(
  FileWorkspace.layer(),
  MagicSniffer.layer,
  WorkerPool.layer({}),
  SnapshotStore.memoryLayer,
  ClipboardService.layer,
  BrowserSignals.layer,
  WasmLoader.staticLayer,
)
