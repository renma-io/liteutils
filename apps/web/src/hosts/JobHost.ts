import { Effect, Layer, Schema, Stream } from "effect"
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import { FileDrop, Progress, SortableList } from "effect/ui/kit"
import {
  decodeValues,
  type FieldIssue,
  type FieldSpec,
  type Fields,
  type JobDefinition,
  type Result,
} from "@liteutils/toolkit"
import { TOOL_TIMEOUT_MS, WorkspaceFile } from "@liteutils/domain"
import { getTool, type CatalogTool } from "@liteutils/tools-catalog"
import { subscribeSnapshots } from "@liteutils/ui-bridge"
import { DeskEntry } from "../deskStore.ts"
import { ResultBlocks } from "../blocks/ResultBlocks.ts"
import { mimeGroup } from "../blocks/shared.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { DeskList, DeskSave, DeskStageFile } from "../commands/Desk.ts"
import { CreateStack, CreateStackResult, type CreateStackItem } from "../commands/StackCreate.ts"
import { HistoryRecordTool } from "../commands/History.ts"
import { ChainBar } from "../flow/ChainBar.ts"
import {
  chainFilesFromWorkspace,
  chainHandoffFor,
  chainOutputFormat,
  chainStepInput,
  chooseChainTarget,
  ensureChainCurrent,
  saveChainAsRecipe,
} from "../flow/chainSession.ts"
import {
  adoptChainFiles,
  adoptChainValues,
  chainSeedFor,
  consumeChainStaged,
  recordChainValues,
} from "../flow/chainStorage.ts"
import { FolderPick } from "../files/FolderPick.ts"
import { AppRoute } from "../routes.ts"
import {
  DEFAULT_STACK_DELIVERY,
  stackNameFor,
  stackStepFor,
  STACK_FILE_LIMIT,
} from "../stacks/entry.ts"
import {
  InspectJobFiles,
  JobFileInspection,
  JobInspectFact as JobInspectFactSchema,
  releasePreviewUrl,
} from "../commands/JobFiles.ts"
import { FieldControl } from "../fields/index.ts"
import { rawValues } from "../fields/model.ts"
import { Icon } from "../Icon.ts"
import { ToolPipeline, ToolPipelineDispatch } from "../layers/ToolPipelineActor.ts"
import { StatusLine } from "../shell/StatusLine.ts"
import { ToolHeader } from "../shell/ToolHeader.ts"
import { Button } from "../ui/index.ts"
import { isResult } from "../workers/jobValues.ts"
import { JOB_FILES_EVENT, isJobFilesEventDetail } from "./jobEvents.ts"
import {
  acceptLabel,
  canRunLive,
  dropHeading,
  fileTypeLabel,
  formatBytes,
  isRunStatus,
  jobStatus,
  matchesJobFile,
  mimeForName,
  outputBytes,
  outputFileCount,
  runLabel,
  runManyLabel,
  uniqueZipNames,
  zipNameFor,
  type JobInspectFact as JobFact,
  type JobRunStatus,
} from "./jobHostModel.ts"

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})
type StagedFile = typeof StagedFile.Type

const ChainCrumb = Schema.Struct({
  id: Schema.String,
  tool: Schema.String,
  name: Schema.String,
})

const ChainStaged = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("text"),
    text: Schema.String,
    format: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("files"),
    files: Schema.Array(WorkspaceFile),
  }),
])

const ChainSeed = Schema.Struct({
  values: Schema.Record(Schema.String, Schema.Unknown),
  staged: Schema.NullOr(ChainStaged),
  text: Schema.NullOr(Schema.String),
  files: Schema.Array(WorkspaceFile),
})

const JobProps = Schema.Struct({
  slug: Schema.String,
  favorite: Schema.Boolean,
  staged: Schema.Array(StagedFile),
  chain: Schema.Array(ChainCrumb),
})
type JobProps = typeof JobProps.Type

const JobFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
  lastModified: Schema.Finite,
  facts: Schema.Array(JobInspectFactSchema),
  previewUrl: Schema.NullOr(Schema.String),
})
type JobFile = typeof JobFile.Type

const RunStatus = Schema.Literals([
  "idle",
  "preparingEngine",
  "processing",
  "completed",
  "failed",
  "cancelled",
])

const Model = Schema.Struct({
  files: Schema.Array(JobFile),
  raw: Schema.Record(Schema.String, Schema.Unknown),
  status: RunStatus,
  progress: Schema.Finite,
  stage: Schema.String,
  result: Schema.NullOr(Schema.Unknown),
  resultText: Schema.String,
  outputUrls: Schema.Record(Schema.String, Schema.String),
  error: Schema.NullOr(Schema.String),
  notice: Schema.NullOr(Schema.String),
  deskEntries: Schema.Array(DeskEntry),
  deskBusy: Schema.Boolean,
  deskNote: Schema.NullOr(Schema.String),
  zipping: Schema.Boolean,
  zipNote: Schema.NullOr(Schema.String),
  optionsOpen: Schema.Boolean,
  inspecting: Schema.Boolean,
  livePending: Schema.Boolean,
  liveRevision: Schema.Finite,
  creatingStack: Schema.Boolean,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Mounted: { chain: Schema.NullOr(ChainSeed) },
  ChainChosen: { slug: Schema.String },
  ChainFilesStaged: { target: Schema.String, files: Schema.Array(WorkspaceFile) },
  ChainSaved: {},
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesRejected: { reason: Schema.String },
  FilesStaged: { files: Schema.Array(WorkspaceFile) },
  FilesInspected: { inspections: Schema.Array(JobFileInspection) },
  RunManyPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  StackCreated: { result: CreateStackResult },
  SamplePicked: {},
  SampleStaged: { file: Schema.NullOr(WorkspaceFile), error: Schema.NullOr(Schema.String) },
  DeskLoaded: { entries: Schema.Array(DeskEntry) },
  DeskStage: { id: Schema.String },
  DeskStaged: { file: Schema.NullOr(WorkspaceFile), error: Schema.NullOr(Schema.String) },
  Remove: { id: Schema.String },
  Reordered: { from: Schema.Finite, to: Schema.Finite },
  FieldChanged: { field: Schema.String, value: Schema.Unknown },
  ResetOptions: {},
  Run: {},
  LiveRun: {},
  Cancel: {},
  StartOver: {},
  ToggleOptions: {},
  CloseOptions: {},
  PipelineChanged: {
    status: RunStatus,
    progress: Schema.Finite,
    stage: Schema.String,
    resultText: Schema.String,
    result: Schema.NullOr(Schema.Unknown),
    error: Schema.NullOr(Schema.String),
  },
  SaveDesk: {},
  DeskSaved: { count: Schema.Finite, error: Schema.NullOr(Schema.String) },
  DownloadZip: {},
  ZipDone: { name: Schema.String },
  ZipFailed: { message: Schema.String },
  NoticeDismiss: {},
  HistoryRecorded: {},
})
type Message = typeof Message.Type

const outputKey = (name: string, mime: string, size: number): string =>
  `${name}\u0000${mime}\u0000${size}`

const resultOf = (value: unknown): Result | undefined => (isResult(value) ? value : undefined)

const disposeOutputUrls = (urls: Readonly<Record<string, string>>): void => {
  for (const url of Object.values(urls)) releasePreviewUrl(url)
}

const outputUrlsFor = (result: Result): Readonly<Record<string, string>> => {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return {}
  const urls: Record<string, string> = {}
  for (const block of result.blocks) {
    if (block.kind !== "file" || !(block.data instanceof Blob)) continue
    urls[outputKey(block.name, block.mime, block.data.size)] = URL.createObjectURL(block.data)
  }
  return urls
}

const resultFiles = (result: Result | undefined): ReadonlyArray<File> => {
  if (result === undefined) return []
  return result.blocks.flatMap((block) =>
    block.kind === "file"
      ? [new File([block.data], block.name, { type: block.mime || "application/octet-stream" })]
      : [],
  )
}

const filesForDesk = (result: Result | undefined, slug: string): ReadonlyArray<File> => {
  const files = resultFiles(result)
  if (files.length > 0) return files
  const text = result?.primaryText?.trim() ?? ""
  if (text.length === 0) return []
  return [new File([`${text}\n`], `${slug}-result.txt`, { type: "text/plain" })]
}

const errorMessage = (cause: unknown): string =>
  cause instanceof Error && cause.message.trim().length > 0
    ? cause.message
    : "The ZIP could not be built."

const makeZip = async (files: ReadonlyArray<File>): Promise<Blob> => {
  const { Zip, ZipDeflate } = await import("fflate")
  const names = uniqueZipNames(files.map((file) => file.name))
  const chunks: Array<ArrayBuffer> = []
  const complete = new Promise<void>((resolve, reject) => {
    const zip = new Zip((error, chunk, final) => {
      if (error !== null) {
        reject(error)
        return
      }
      chunks.push(Uint8Array.from(chunk).buffer)
      if (final) resolve()
    })
    void (async () => {
      try {
        for (const [index, file] of files.entries()) {
          const entry = new ZipDeflate(names[index] ?? file.name, { level: 6 })
          zip.add(entry)
          const reader = file.stream().getReader()
          for (;;) {
            const chunk = await reader.read()
            if (chunk.done) {
              entry.push(new Uint8Array(0), true)
              break
            }
            entry.push(chunk.value)
          }
        }
        zip.end()
      } catch (cause) {
        reject(cause)
      }
    })()
  })
  await complete
  return new Blob(chunks, { type: "application/zip" })
}

const downloadBlob = (blob: Blob, name: string): void => {
  if (typeof document === "undefined") return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = name
  anchor.rel = "noopener"
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const downloadZip = async (files: ReadonlyArray<File>, name: string): Promise<string> => {
  downloadBlob(await makeZip(files), name)
  return name
}

const DownloadAllZip = Command.make(
  "JobDownloadAllZip",
  { args: { files: Schema.Array(Schema.instanceOf(File)), name: Schema.String } },
  ({ files, name }) =>
    Effect.tryPromise({
      try: () => downloadZip([...files], name),
      catch: errorMessage,
    }).pipe(
      Effect.map((downloaded) => Message.ZipDone({ name: downloaded })),
      Effect.catch((message) => Effect.succeed(Message.ZipFailed({ message }))),
    ),
)

const isVisible = (field: FieldSpec, raw: Readonly<Record<string, unknown>>): boolean => {
  if (field.visibleWhen === undefined) return true
  const actual = raw[field.visibleWhen.field]
  return field.visibleWhen.is.some((expected) =>
    typeof expected === "boolean" ? actual === expected : String(actual) === expected,
  )
}

const issueCount = (issues: ReadonlyArray<FieldIssue>): number => issues.length

const formatReason = (
  reason: string,
  accepts: JobDefinition<Fields>["meta"]["accepts"],
): string => {
  switch (reason) {
    case "too-many-files":
      return accepts.multiple
        ? "Add a smaller batch at a time."
        : "This job takes one file at a time."
    case "invalid-type":
      return `Choose ${acceptLabel(accepts)}.`
    case "file-too-large":
      return "That file is larger than this page can accept."
    default:
      return "That drop could not be accepted."
  }
}

const acceptProps = (
  accepts: JobDefinition<Fields>["meta"]["accepts"],
): {
  readonly accept?: ReadonlyArray<string>
  readonly multiple: boolean
} => {
  const accept = [...accepts.mimes, ...accepts.extensions]
  return {
    ...(accept.length === 0 ? {} : { accept }),
    // One-file jobs accept a batch too: the batch becomes a stack.
    multiple: true,
  }
}

const reconcileIncoming = (
  model: Model,
  accepts: JobDefinition<Fields>["meta"]["accepts"],
  incoming: ReadonlyArray<File>,
): { readonly files: ReadonlyArray<File>; readonly error: string | null } => {
  const matching = incoming.filter((file) =>
    matchesJobFile(accepts, { name: file.name, mime: file.type }),
  )
  const rejected = incoming.length - matching.length
  // A one-file job still accepts several inputs: they become a stack. The
  // declared `max` (or the shared stack ceiling) bounds one batch.
  const limit = accepts.max ?? STACK_FILE_LIMIT
  const room = Math.max(0, limit - model.files.length)
  const files = matching.slice(0, room)
  let error: string | null = null
  if (files.length < matching.length) {
    error = `This job takes at most ${limit} files at a time.`
  }
  if (rejected > 0 && error === null) {
    error = `${rejected} ${rejected === 1 ? "file was" : "files were"} skipped; this job takes ${acceptLabel(accepts)}.`
  }
  return { files, error }
}

const fileFromWorkspace = (file: WorkspaceFile): JobFile => ({
  id: file.id,
  name: file.name,
  size: file.size,
  mime: file.mime || mimeForName(file.name),
  lastModified: file.lastModified,
  facts: [],
  previewUrl: null,
})

const appendFiles = (
  model: Model,
  incoming: ReadonlyArray<WorkspaceFile>,
): { readonly model: Model; readonly ids: ReadonlyArray<string> } => {
  const known = new Set(model.files.map((file) => file.id))
  const fresh = incoming.filter((file) => !known.has(file.id)).map(fileFromWorkspace)
  if (fresh.length === 0) return { model, ids: [] }
  return {
    model: { ...model, files: [...model.files, ...fresh] },
    ids: fresh.map((file) => file.id),
  }
}

const requestInspect = (ids: ReadonlyArray<string>) =>
  ids.length === 0
    ? null
    : InspectJobFiles.make({ ids: [...ids] }).pipe(
        Command.map((inspections) =>
          Message.FilesInspected({
            inspections: inspections.map((inspection) => ({ ...inspection })),
          }),
        ),
      )

/**
 * One job page, from the empty dropzone through the result. The component is
 * built by `makeJobHost` from one loaded definition, so its fields, accepts,
 * inspect and run are fixed for the lifetime of the page.
 */
export interface JobHostOptions {
  readonly tool?: CatalogTool | undefined
}

export const makeJobHost = <F extends Fields>(
  definition: JobDefinition<F>,
  pageSlug: string,
  options: JobHostOptions = {},
) => buildJobHost(definition, pageSlug, options)

const buildJobHost = <F extends Fields>(
  definition: JobDefinition<F>,
  pageSlug: string,
  options: JobHostOptions,
) => {
  const meta = definition.meta
  const preset = meta.presets.find((candidate) => candidate.slug === pageSlug) ?? meta.presets[0]
  if (preset === undefined) throw new Error(`The job ${pageSlug} has no preset.`)
  const presetSlug = preset.slug
  const locked = new Set(Object.keys(preset.locked ?? {}))
  const defaults = rawValues(meta.fields, {
    ...preset.defaults,
    ...preset.locked,
  })
  const tool = options.tool ?? getTool(pageSlug)
  const pageName = tool?.name ?? preset.name

  const chainStep = (raw: Readonly<Record<string, unknown>>) =>
    tool === undefined ? undefined : chainStepInput(tool, raw, meta.version ?? 1)

  const JobHostView = Html.component({
    name: "JobHost",
    props: JobProps,
    model: Model,
    message: Message,
  }).make({
    init: ($) => {
      const files = $.props.staged.map((file) => ({
        id: file.id,
        name: file.name,
        size: file.size,
        mime: mimeForName(file.name),
        lastModified: 0,
        facts: [] as ReadonlyArray<JobFact>,
        previewUrl: null,
      }))
      return {
        files,
        raw: defaults,
        status: "idle" as const,
        progress: 0,
        stage: "",
        result: null,
        resultText: "",
        outputUrls: {},
        error: null,
        notice: null,
        deskEntries: [],
        deskBusy: false,
        deskNote: null,
        zipping: false,
        zipNote: null,
        optionsOpen: false,
        inspecting: false,
        livePending: false,
        liveRevision: 0,
        creatingStack: false,
      }
    },
    update: ($, message) => {
      const run = (model: Model) => {
        const ids = model.files.map((file) => file.id)
        disposeOutputUrls(model.outputUrls)
        return $.set({
          ...model,
          livePending: false,
          result: null,
          resultText: "",
          outputUrls: {},
          error: null,
          notice: null,
          progress: 0,
          stage: "Starting",
        }).run(
          ToolPipelineDispatch.make({
            event: {
              type: "RUN",
              inputIds: [...ids],
              options: { ...model.raw },
            },
          }),
        )
      }

      /**
       * A stack snapshots the same option values the page has right now, so
       * the person never re-enters them on a separate form (UI_SPEC §8.2).
       */
      const startStack = (
        model: Model,
        items: ReadonlyArray<CreateStackItem>,
        mode?: "each" | "all",
      ) =>
        $.set({ ...model, creatingStack: true, notice: null }).run(
          CreateStack.make({
            name: stackNameFor(pageName, items.length),
            source: {
              type: "tool",
              step: stackStepFor({
                tool: presetSlug,
                impl: tool?.impl ?? presetSlug,
                version: meta.version,
                values: { ...model.raw },
                ...(mode === undefined ? {} : { mode }),
              }),
            },
            delivery: DEFAULT_STACK_DELIVERY,
            fanIn: "stop",
            storage: "files",
            items: [...items],
          }).pipe(Command.map((result) => Message.StackCreated({ result }))),
        )

      switch (message._tag) {
        case "Mounted": {
          let next = $.model
          const seed = message.chain
          if (seed !== null) {
            next = { ...next, raw: { ...defaults, ...seed.values } }
            const incoming = [
              ...seed.files,
              ...(seed.staged !== null && seed.staged.type === "files" ? seed.staged.files : []),
            ]
            if (incoming.length > 0) {
              next = appendFiles(next, incoming).model
              adoptChainFiles(
                presetSlug,
                incoming.map((file) => ({ ...file })),
              )
            }
            adoptChainValues(presetSlug, next.raw, {
              impl: meta.id,
              kind: "job",
              v: meta.version ?? 1,
            })
            consumeChainStaged(presetSlug)
          }
          const ids = next.files.map((file) => file.id)
          const inspect = requestInspect(ids)
          return $.set(next).run(
            DeskList.make({}).pipe(Command.map((entries) => Message.DeskLoaded({ entries }))),
            HistoryRecordTool.make({ slug: presetSlug, name: pageName }).pipe(
              Command.map(() => Message.HistoryRecorded()),
            ),
            ...(inspect === null ? [] : [inspect]),
          )
        }
        case "FilesPicked": {
          if (isRunStatus($.model.status)) {
            return {
              ...$.model,
              notice: "Cancel or wait for the current run before adding files.",
            }
          }
          const reconciled = reconcileIncoming($.model, meta.accepts, message.files)
          if (reconciled.files.length === 0) {
            return {
              ...$.model,
              notice:
                reconciled.error ??
                `Choose ${acceptLabel(meta.accepts)} to run ${meta.primaryAction.toLowerCase()}.`,
            }
          }
          return $.set({
            ...$.model,
            notice: reconciled.error,
          }).run(
            StageFiles.make({ files: [...reconciled.files] }).pipe(
              Command.map((files) => Message.FilesStaged({ files: [...files] })),
            ),
          )
        }
        case "FilesRejected":
          return {
            ...$.model,
            notice: formatReason(message.reason, meta.accepts),
          }
        case "FilesStaged": {
          const appended = appendFiles($.model, message.files)
          const inspect = requestInspect(appended.ids)
          return $.set({
            ...appended.model,
            notice: appended.ids.length === 0 ? "Those files are already staged." : $.model.notice,
            inspecting: inspect !== null,
          }).run(...(inspect === null ? [] : [inspect]))
        }
        case "FilesInspected": {
          let next = $.model
          for (const inspection of message.inspections) {
            const index = next.files.findIndex((file) => file.id === inspection.id)
            if (index < 0) {
              releasePreviewUrl(inspection.previewUrl)
              continue
            }
            const file = next.files[index]
            if (file === undefined) continue
            if (file.previewUrl !== null) releasePreviewUrl(file.previewUrl)
            next = {
              ...next,
              files: next.files.map((candidate) =>
                candidate.id === inspection.id
                  ? {
                      ...candidate,
                      facts: [...inspection.facts],
                      previewUrl: inspection.previewUrl,
                    }
                  : candidate,
              ),
            }
          }
          return { ...next, inspecting: false }
        }
        case "RunManyPicked": {
          if (isRunStatus($.model.status) || $.model.creatingStack) return $.model
          const decoded = decodeValues(meta.fields, $.model.raw)
          if (issueCount(decoded.issues) > 0) {
            return {
              ...$.model,
              notice: decoded.issues[0]?.message ?? "Check the options before starting a stack.",
            }
          }
          const files = message.files.filter((file) =>
            matchesJobFile(meta.accepts, { name: file.name, mime: file.type }),
          )
          if (files.length !== message.files.length) {
            return {
              ...$.model,
              notice: `Choose ${acceptLabel(meta.accepts)} to run this job on many files.`,
            }
          }
          if (files.length === 0) return $.model
          if (meta.chain === false) {
            return {
              ...$.model,
              notice: "This tool handles one file at a time and cannot be stacked.",
            }
          }
          const limit = meta.accepts.max ?? STACK_FILE_LIMIT
          if (files.length > limit) {
            return {
              ...$.model,
              notice: `This job takes at most ${limit} files at a time.`,
            }
          }
          if (files.length < (meta.accepts.min ?? 1)) {
            return {
              ...$.model,
              notice: `Add at least ${meta.accepts.min ?? 1} ${acceptLabel(meta.accepts)}.`,
            }
          }
          return startStack(
            $.model,
            files.map((file) => ({ file })),
            "each",
          )
        }
        case "StackCreated": {
          if (!message.result.ok) {
            return {
              ...$.model,
              creatingStack: false,
              notice: message.result.message,
            }
          }
          if (message.result.id === null) {
            return {
              ...$.model,
              creatingStack: false,
              notice: "The stack could not be created.",
            }
          }
          return $.run(
            Router.Push.make({
              route: AppRoute.StackDetail({ params: { id: message.result.id } }),
            }).pipe(Command.asNoop),
          )
        }
        case "SamplePicked": {
          if (meta.sample === undefined) return $.model
          if (isRunStatus($.model.status)) return $.model
          return $.set({ ...$.model, notice: null }).run(
            StageSample.make({ kind: meta.sample }).pipe(
              Command.map((result) =>
                Message.SampleStaged({
                  file: result.file ?? null,
                  error: result.error ?? null,
                }),
              ),
            ),
          )
        }
        case "SampleStaged": {
          if (message.file === null) {
            return { ...$.model, notice: message.error ?? "The sample could not be built." }
          }
          const appended = appendFiles($.model, [message.file])
          const inspect = requestInspect(appended.ids)
          return $.set({
            ...appended.model,
            notice: message.error,
            inspecting: inspect !== null,
          }).run(...(inspect === null ? [] : [inspect]))
        }
        case "DeskLoaded":
          return { ...$.model, deskEntries: [...message.entries] }
        case "DeskStage":
          if (isRunStatus($.model.status)) return $.model
          return $.set({ ...$.model, deskBusy: true, deskNote: null }).run(
            DeskStageFile.make({ id: message.id }).pipe(
              Command.map((result) =>
                Message.DeskStaged({ file: result.file ?? null, error: result.error ?? null }),
              ),
            ),
          )
        case "DeskStaged": {
          if (message.file === null) {
            return {
              ...$.model,
              deskBusy: false,
              deskNote: message.error ?? "That Desk file could not be staged.",
            }
          }
          const appended = appendFiles($.model, [message.file])
          const inspect = requestInspect(appended.ids)
          return $.set({
            ...appended.model,
            deskBusy: false,
            deskNote: `Staged “${message.file.name}” from the Desk.`,
            inspecting: inspect !== null,
          }).run(...(inspect === null ? [] : [inspect]))
        }
        case "Remove": {
          const removed = $.model.files.find((file) => file.id === message.id)
          releasePreviewUrl(removed?.previewUrl)
          return {
            ...$.model,
            files: $.model.files.filter((file) => file.id !== message.id),
          }
        }
        case "Reordered": {
          const files = [...$.model.files]
          const [moved] = files.splice(message.from, 1)
          if (moved === undefined) return $.model
          files.splice(message.to, 0, moved)
          return { ...$.model, files }
        }
        case "FieldChanged": {
          const raw = { ...$.model.raw, [message.field]: message.value }
          recordChainValues(presetSlug, raw)
          const decoded = decodeValues(meta.fields, raw)
          const ready =
            issueCount(decoded.issues) === 0 && $.model.files.length >= (meta.accepts.min ?? 1)
          const livePending = meta.live === true && canRunLive($.model.files, ready)
          if (livePending && isRunStatus($.model.status)) {
            return $.set({
              ...$.model,
              raw,
              livePending,
              liveRevision: $.model.liveRevision + 1,
            }).run(ToolPipelineDispatch.make({ event: { type: "CANCEL" } }))
          }
          return {
            ...$.model,
            raw,
            livePending,
            liveRevision: livePending ? $.model.liveRevision + 1 : $.model.liveRevision,
          }
        }
        case "ResetOptions": {
          recordChainValues(presetSlug, defaults)
          const decoded = decodeValues(meta.fields, defaults)
          const livePending =
            meta.live === true &&
            canRunLive(
              $.model.files,
              issueCount(decoded.issues) === 0 && $.model.files.length >= (meta.accepts.min ?? 1),
            )
          if (livePending && isRunStatus($.model.status)) {
            return $.set({
              ...$.model,
              raw: defaults,
              livePending,
              liveRevision: $.model.liveRevision + 1,
            }).run(ToolPipelineDispatch.make({ event: { type: "CANCEL" } }))
          }
          return {
            ...$.model,
            raw: defaults,
            livePending,
            liveRevision: livePending ? $.model.liveRevision + 1 : $.model.liveRevision,
          }
        }
        case "Run": {
          const decoded = decodeValues(meta.fields, $.model.raw)
          if (
            issueCount(decoded.issues) > 0 ||
            $.model.files.length < (meta.accepts.min ?? 1) ||
            isRunStatus($.model.status) ||
            $.model.creatingStack
          ) {
            return $.model
          }
          if (!meta.accepts.multiple && $.model.files.length > 1) {
            if (meta.chain === false) {
              return {
                ...$.model,
                notice: "This tool handles one file at a time. Remove the extra files to run it.",
              }
            }
            return startStack(
              $.model,
              $.model.files.map((file) => ({ id: file.id })),
            )
          }
          return run($.model)
        }
        case "LiveRun": {
          const decoded = decodeValues(meta.fields, $.model.raw)
          if (
            issueCount(decoded.issues) > 0 ||
            $.model.files.length < (meta.accepts.min ?? 1) ||
            isRunStatus($.model.status)
          ) {
            return { ...$.model, livePending: false }
          }
          return run($.model)
        }
        case "Cancel":
          return $.set({ ...$.model, livePending: false }).run(
            ToolPipelineDispatch.make({ event: { type: "CANCEL" } }),
          )
        case "StartOver": {
          for (const file of $.model.files) releasePreviewUrl(file.previewUrl)
          disposeOutputUrls($.model.outputUrls)
          return $.set({
            ...$.model,
            files: [],
            result: null,
            resultText: "",
            outputUrls: {},
            error: null,
            notice: null,
            progress: 0,
            stage: "",
            status: "idle",
            livePending: false,
            zipNote: null,
            deskNote: null,
            creatingStack: false,
          }).run(ToolPipelineDispatch.make({ event: { type: "RESET" } }))
        }
        case "ChainChosen": {
          const result = resultOf($.model.result)
          const from = chainStep($.model.raw)
          if (result === undefined || from === undefined || $.model.status !== "completed") {
            return { ...$.model, notice: "Run the job before continuing the chain." }
          }
          const target = getTool(message.slug)
          if (target === undefined) {
            return { ...$.model, notice: "That next tool is not available." }
          }
          ensureChainCurrent(from)
          const printable =
            result.primaryText === undefined && $.model.resultText.trim().length > 0
              ? { ...result, primaryText: $.model.resultText }
              : result
          const handoff = chainHandoffFor(message.slug, printable, chainOutputFormat(tool, "text"))
          if (!handoff.ok) return { ...$.model, notice: handoff.message }
          if (handoff.type === "text") {
            const pushed = chooseChainTarget(from, message.slug, handoff.staged)
            if (!pushed.ok) return { ...$.model, notice: pushed.message }
            return $.set({ ...$.model, notice: null }).run(
              Router.Push.make({
                route: AppRoute.Tool({ params: { slug: message.slug } }),
              }).pipe(Command.asNoop),
            )
          }
          return $.set({ ...$.model, notice: null }).run(
            StageFiles.make({ files: [...handoff.files] }).pipe(
              Command.map((files) =>
                Message.ChainFilesStaged({
                  target: message.slug,
                  files: files.map((file) => ({ ...file })),
                }),
              ),
            ),
          )
        }
        case "ChainFilesStaged": {
          const from = chainStep($.model.raw)
          if (from === undefined) {
            return { ...$.model, notice: "The current step could not be recorded." }
          }
          const pushed = chooseChainTarget(from, message.target, {
            type: "files",
            files: chainFilesFromWorkspace(message.files),
          })
          if (!pushed.ok) return { ...$.model, notice: pushed.message }
          return $.set({ ...$.model, notice: null }).run(
            Router.Push.make({
              route: AppRoute.Tool({ params: { slug: message.target } }),
            }).pipe(Command.asNoop),
          )
        }
        case "ChainSaved": {
          const from = chainStep($.model.raw)
          if (from === undefined) {
            return { ...$.model, notice: "This job is not part of a chain." }
          }
          ensureChainCurrent(from)
          const saved = saveChainAsRecipe()
          return { ...$.model, notice: saved.message }
        }
        case "ToggleOptions":
          return { ...$.model, optionsOpen: !$.model.optionsOpen }
        case "CloseOptions":
          return { ...$.model, optionsOpen: false }
        case "PipelineChanged": {
          const nextResult =
            message.status === "completed" ? (resultOf(message.result) ?? null) : null
          if (message.status === "completed" || nextResult === null) {
            disposeOutputUrls($.model.outputUrls)
          }
          return {
            ...$.model,
            status: message.status,
            progress: message.progress,
            stage: message.stage,
            result: nextResult,
            resultText: message.resultText,
            outputUrls: nextResult === null ? {} : outputUrlsFor(nextResult),
            error: message.error,
          }
        }
        case "SaveDesk": {
          const files = filesForDesk(resultOf($.model.result), presetSlug)
          if (files.length === 0) {
            return { ...$.model, deskNote: "The result has no bytes to save." }
          }
          return $.set({ ...$.model, deskBusy: true, deskNote: null }).run(
            DeskSave.make({ files: [...files] }).pipe(
              Command.map((result) =>
                Message.DeskSaved({
                  count: result.entries.length,
                  error: result.error,
                }),
              ),
            ),
          )
        }
        case "DeskSaved":
          return $.set({
            ...$.model,
            deskBusy: false,
            deskNote:
              message.error ??
              `Saved ${message.count} ${message.count === 1 ? "file" : "files"} to the Desk.`,
          }).run(DeskList.make({}).pipe(Command.map((entries) => Message.DeskLoaded({ entries }))))
        case "DownloadZip": {
          const result = resultOf($.model.result)
          const files = resultFiles(result)
          if (files.length === 0) {
            return { ...$.model, zipNote: "The result has no files to ZIP." }
          }
          return $.set({ ...$.model, zipping: true, zipNote: null }).run(
            DownloadAllZip.make({
              files: [...files],
              name: zipNameFor(result, presetSlug),
            }),
          )
        }
        case "ZipDone":
          return {
            ...$.model,
            zipping: false,
            zipNote: `Downloaded ${message.name}.`,
          }
        case "ZipFailed":
          return { ...$.model, zipping: false, zipNote: message.message }
        case "NoticeDismiss":
          return { ...$.model, notice: null }
        case "HistoryRecorded":
          return $.model
        default:
          return $.model
      }
    },
    subscriptions: ({ model, props }) => {
      const decoded = decodeValues(meta.fields, model.raw)
      const ready =
        issueCount(decoded.issues) === 0 && model.files.length >= (meta.accepts.min ?? 1)
      const live =
        meta.live === true &&
        model.livePending &&
        !isRunStatus(model.status) &&
        canRunLive(model.files, ready)
      return [
        Subscription.make("job-host-mounted", 0, () =>
          Stream.fromEffect(
            Effect.sync(() => Message.Mounted({ chain: chainSeedFor(presetSlug) })),
          ),
        ),
        live
          ? Subscription.make("job-live-run", model.liveRevision, () =>
              Stream.fromEffect(Effect.delay(Effect.void, "300 millis")).pipe(
                Stream.as(Message.LiveRun()),
              ),
            )
          : false,
        subscribeSnapshots("job-pipeline", ToolPipeline, (snapshot) => {
          const status: JobRunStatus = snapshot.matches("preparingEngine")
            ? "preparingEngine"
            : snapshot.matches("processing")
              ? "processing"
              : snapshot.matches("completed")
                ? "completed"
                : snapshot.matches("failed")
                  ? "failed"
                  : snapshot.matches("cancelled")
                    ? "cancelled"
                    : "idle"
          return Message.PipelineChanged({
            status,
            progress: snapshot.context.progress,
            stage: snapshot.context.stage,
            resultText: snapshot.context.resultText,
            result: snapshot.context.result,
            error: snapshot.context.error,
          })
        }),
        HtmlSubscription.onCustomEvent(JOB_FILES_EVENT, (payload) => {
          const detail: unknown = payload.detail
          if (!isJobFilesEventDetail(detail) || detail.slug !== props.slug) return undefined
          return Message.FilesPicked({ files: [...detail.files] })
        }),
      ]
    },
    view: (h, model) => {
      const decoded = decodeValues(meta.fields, model.raw)
      const issues = decoded.issues
      const running = isRunStatus(model.status)
      const minFiles = meta.accepts.min ?? 1
      const ready = issues.length === 0 && model.files.length >= minFiles
      const many = meta.chain !== false && !meta.accepts.multiple && model.files.length > 1
      const result = resultOf(model.result)
      const completed = model.status === "completed" && result !== undefined
      const staged = model.files.length > 0
      const resultFileSummaries =
        result === undefined
          ? []
          : result.blocks.flatMap((block) =>
              block.kind === "file"
                ? [{ name: block.name, size: block.data instanceof Blob ? block.data.size : 0 }]
                : [],
            )
      const status = jobStatus({
        status: model.status,
        stage: model.stage,
        progress: model.progress,
        files: model.files,
        resultFiles: resultFileSummaries,
        resultBytes: outputBytes(result),
        accepts: meta.accepts,
        primaryAction: meta.primaryAction,
        error: model.error,
      })
      const disabledReason =
        issues.length > 0
          ? "Fix the highlighted field"
          : model.files.length === 0
            ? `Add ${minFiles} ${acceptLabel(meta.accepts)}`
            : model.files.length < minFiles
              ? `Add ${minFiles} ${acceptLabel(meta.accepts)}`
              : null

      const primaryLabel = model.creatingStack
        ? "Starting stack…"
        : many
          ? runManyLabel(meta.primaryAction, meta.accepts, model.files.length)
          : runLabel(model.status, meta.primaryAction)

      const primaryButton = (testId: string, variant: "primary" | "secondary" = "primary") =>
        h.span.attr("title", disabledReason ?? "").children(
          Button(h, {
            variant,
            size: "lg",
            shape: "compact",
            props: { disabled: running || !ready || model.creatingStack },
            onPress: Message.Run(),
          })
            .attr("data-testid", testId)
            .attr("data-run-mode", many ? "stack" : "single")
            .children(primaryLabel),
        )

      const runManyPicker = (label: string) =>
        FileDrop(h, {
          key: "job-run-each",
          props: { ...acceptProps(meta.accepts), disabled: running || model.creatingStack },
          onEmit: {
            Picked: ({ files }) => Message.RunManyPicked({ files: [...files] }),
            Rejected: ({ reason }) => Message.FilesRejected({ reason }),
          },
          view: (drop) =>
            drop
              .trigger(
                h.button.class(
                  "flex min-h-9 w-full items-center gap-2 rounded-md bg-transparent px-2 text-left text-sm text-ink-2 no-underline hover:bg-surface hover:text-ink",
                ),
              )
              .attr("data-testid", "job-run-each")
              .children(label),
        })

      const runMenu = h.details.class("relative").children(
        h.summary
          .class(
            "inline-flex min-h-9 cursor-pointer list-none items-center justify-center gap-1.5 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface",
          )
          .attr("aria-haspopup", "menu")
          .attr("data-testid", "job-run-menu")
          .children("More", Icon(h, "chevron-down", "size-3")),
        h.div
          .class(
            "absolute right-0 z-50 mt-1 flex w-64 flex-col gap-1 rounded-[var(--radius-field)] border border-hairline-2 bg-canvas p-1 text-ink shadow-pop",
          )
          .attr("role", "menu")
          .children(
            runManyPicker(
              meta.accepts.multiple ? "Run on each file separately…" : "Run on many files…",
            ),
            h.p
              .class("m-0 px-2 pb-1.5 text-[11px] leading-relaxed text-ink-3")
              .children("The current options are copied into a background stack."),
          ),
      )

      const headerActions = h.div.class("flex items-center gap-1.5").children(
        // A chain:false job cannot stack, so the background-stack menu
        // would only offer a command the page refuses.
        meta.chain === false ? null : runMenu,
        primaryButton("job-header-run"),
      )

      const header =
        tool === undefined
          ? h.header
              .class(
                "tool-header sticky top-14 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-md lg:top-0",
              )
              .attr("data-testid", "tool-header")
              .children(
                h.div
                  .class("flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6")
                  .children(
                    h.span
                      .class(
                        "grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-surface text-ink-2",
                      )
                      .children(Icon(h, meta.icon, "size-5")),
                    h.div
                      .class("flex min-w-0 flex-1 flex-col")
                      .children(
                        h.span
                          .class(
                            "truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3",
                          )
                          .children("Development"),
                        h.h1
                          .class(
                            "m-0 truncate text-xl font-semibold leading-tight tracking-tight text-ink",
                          )
                          .children(pageName),
                      ),
                    h.div
                      .class(
                        "flex w-full flex-wrap items-center justify-end gap-1.5 sm:ml-auto sm:w-auto",
                      )
                      .children(headerActions),
                  ),
              )
          : ToolHeader(h, {
              tool,
              favorite: h.props.favorite,
              chain: h.props.chain,
              statusLabel: running
                ? `${Math.round(model.progress)}%`
                : model.status === "completed"
                  ? "Done"
                  : model.status === "failed"
                    ? "Failed"
                    : ready
                      ? "Ready"
                      : "Add files",
              actions: headerActions,
            })

      const chooseFilesButton = (
        label: string,
        testId: string,
        variant: "primary" | "quiet" = "primary",
      ) =>
        FileDrop(h, {
          key: testId,
          props: { ...acceptProps(meta.accepts), disabled: running },
          onEmit: {
            Picked: ({ files }) => Message.FilesPicked({ files: [...files] }),
            Rejected: ({ reason }) => Message.FilesRejected({ reason }),
          },
          view: (drop) =>
            drop
              .trigger(
                Button(h, {
                  variant: variant === "primary" ? "primary" : "secondary",
                  size: "lg",
                  shape: "compact",
                }),
              )
              .attr("data-testid", testId)
              .children(label),
        })

      const matchingDesk = model.deskEntries.filter((entry) =>
        matchesJobFile(meta.accepts, { name: entry.name, mime: entry.mime }),
      )

      const notice =
        model.notice === null
          ? null
          : h.p
              .class(
                "m-0 flex flex-wrap items-center gap-2 rounded-[var(--radius-field)] border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-ink-2",
              )
              .attr("role", "status")
              .attr("data-testid", "job-notice")
              .children(
                model.notice,
                h.button
                  .class("text-xs font-medium text-accent underline-offset-2 hover:underline")
                  .attr("type", "button")
                  .on("click", Message.NoticeDismiss())
                  .children("Dismiss"),
              )

      const emptyState = h.section
        .class(
          "flex flex-col items-center gap-4 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 py-10 text-center shadow-card",
        )
        .attr("data-testid", "job-empty")
        .attr("tabindex", "0")
        .on("paste", ({ files }) =>
          files.length > 0 ? Message.FilesPicked({ files: [...files] }) : undefined,
        )
        .children(
          h.span
            .class(
              "grid size-12 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card text-ink-2",
            )
            .children(Icon(h, meta.icon, "size-6")),
          h.div
            .class("flex flex-col gap-1")
            .children(
              h.h2
                .class("m-0 text-xl font-semibold tracking-tight text-ink")
                .children(dropHeading(meta.primaryAction, meta.accepts)),
              h.p.class("m-0 text-sm text-ink-3").children(fileTypeLabel(meta.accepts)),
            ),
          h.div.class("flex flex-wrap items-center justify-center gap-2").children(
            chooseFilesButton("Choose files", "job-choose-files"),
            FolderPick(h, {
              label: "Choose a folder",
              testId: "job-folder-input",
              accept: acceptProps(meta.accepts).accept ?? [],
              disabled: running,
              onFiles: (files) => Message.FilesPicked({ files: [...files] }),
            }),
            meta.sample === undefined
              ? null
              : Button(h, {
                  variant: "secondary",
                  size: "lg",
                  shape: "compact",
                  props: { disabled: running },
                  onPress: Message.SamplePicked(),
                })
                  .attr("data-testid", "job-sample")
                  .children("Try a sample"),
          ),
          h.p.class("m-0 text-xs text-ink-3").children("or paste ⌘V"),
          notice,
          matchingDesk.length === 0
            ? null
            : h.div
                .class(
                  "mt-2 flex w-full max-w-xl flex-col gap-2 border-t border-hairline pt-4 text-left",
                )
                .children(
                  h.h3
                    .class("m-0 text-xs font-semibold uppercase tracking-wide text-ink-3")
                    .children("Pick from Desk"),
                  h.ul.class("m-0 flex list-none flex-col gap-1 p-0").children(
                    ...matchingDesk.slice(0, 4).map((entry) =>
                      h.li
                        .key(entry.id)
                        .class(
                          "flex min-h-10 items-center justify-between gap-3 rounded-md border border-hairline bg-card px-3 py-1.5",
                        )
                        .children(
                          h.span.class("min-w-0 truncate text-sm text-ink-2").children(entry.name),
                          Button(h, {
                            variant: "secondary",
                            size: "sm",
                            shape: "compact",
                            props: { disabled: model.deskBusy || running },
                            onPress: Message.DeskStage({ id: entry.id }),
                          })
                            .attr("data-testid", "job-desk-stage")
                            .children("Stage"),
                        ),
                    ),
                  ),
                ),
        )

      const fileCard = (file: JobFile) => {
        const group = mimeGroup(file.mime)
        const thumbnail =
          file.previewUrl === null
            ? h.span
                .class(
                  "grid size-12 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card text-ink-3",
                )
                .children(Icon(h, "file", "size-5"))
            : group === "image"
              ? h.img
                  .class(
                    "size-12 shrink-0 rounded-[var(--radius-field)] border border-hairline object-cover",
                  )
                  .attr("src", file.previewUrl)
                  .attr("alt", file.name)
                  .attr("loading", "lazy")
                  .attr("decoding", "async")
              : group === "pdf"
                ? h.iframe
                    .class(
                      "pointer-events-none size-12 shrink-0 rounded-[var(--radius-field)] border border-hairline bg-white",
                    )
                    .attr("src", file.previewUrl)
                    .attr("title", file.name)
                    .attr("loading", "lazy")
                    .attr("tabindex", "-1")
                : h.span
                    .class(
                      "grid size-12 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card text-ink-3",
                    )
                    .children(Icon(h, "file", "size-5"))
        return h.div.class("flex min-w-0 flex-1 items-center gap-3").children(
          thumbnail,
          h.div
            .class("flex min-w-0 flex-1 flex-col gap-0.5")
            .children(
              h.p.class("m-0 min-w-0 truncate text-sm font-medium text-ink").children(file.name),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  [
                    formatBytes(file.size),
                    ...file.facts.slice(0, 3).map((fact) => `${fact.label}: ${fact.value}`),
                  ].join(" · "),
                ),
            ),
          Button(h, {
            variant: "quiet",
            size: "sm",
            shape: "compact",
            props: { disabled: running },
            onPress: Message.Remove({ id: file.id }),
          })
            .class("border border-hairline bg-card")
            .attr("aria-label", `Remove ${file.name}`)
            .attr("data-testid", "job-file-remove")
            .children("Remove"),
        )
      }

      const filesSection = h.section
        .class(
          "flex min-w-0 flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card p-3 shadow-card",
        )
        .attr("data-testid", "job-files")
        .children(
          h.div
            .class("flex items-center justify-between gap-3 px-1")
            .children(
              h.h2.class("m-0 text-base font-semibold text-ink").children("Files"),
              h.span
                .class("font-mono text-xs text-ink-3")
                .children(
                  `${model.files.length} ${model.files.length === 1 ? "file" : "files"} · ${formatBytes(
                    model.files.reduce((sum, file) => sum + file.size, 0),
                  )}`,
                ),
            ),
          meta.accepts.multiple
            ? SortableList(h, {
                props: { items: model.files.map((file) => file.id), disabled: running },
                onEmit: ({ from, to }) => Message.Reordered({ from, to }),
                view: (sortable) =>
                  h.div.class("flex flex-col gap-2").children(
                    sortable.list(h.ul.class("m-0 flex list-none flex-col gap-2 p-0")).children(
                      ...model.files.map((file) =>
                        sortable
                          .item({
                            element: h.li,
                            id: file.id,
                          })
                          .class(
                            "flex items-start gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 p-2",
                          )
                          .attr("data-testid", "job-file")
                          .attr("data-file-name", file.name)
                          .children(
                            sortable
                              .handle({
                                element: h.button
                                  .class(
                                    "mt-2 grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface aria-pressed:bg-surface",
                                  )
                                  .attr("aria-label", `Reorder ${file.name}`),
                                id: file.id,
                              })
                              .children(Icon(h, "menu", "size-4")),
                            fileCard(file),
                          ),
                      ),
                    ),
                    sortable
                      .status(h.div.class("sr-only"))
                      .children(
                        sortable.announcement === undefined
                          ? ""
                          : `Moved ${
                              model.files.find((file) => file.id === sortable.announcement?.id)
                                ?.name ?? sortable.announcement.id
                            } to position ${sortable.announcement.position} of ${sortable.announcement.count}.`,
                      ),
                  ),
              })
            : h.ul
                .class("m-0 flex list-none flex-col gap-2 p-0")
                .children(
                  ...model.files.map((file) =>
                    h.li
                      .key(file.id)
                      .class(
                        "flex items-start gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 p-2",
                      )
                      .attr("data-testid", "job-file")
                      .attr("data-file-name", file.name)
                      .children(fileCard(file)),
                  ),
                ),
          h.div
            .class("flex flex-wrap items-center gap-2 px-1 pt-1")
            .children(
              model.files.length >= (meta.accepts.max ?? STACK_FILE_LIMIT)
                ? null
                : chooseFilesButton("Add more", "job-add-files", "quiet"),
              h.span
                .class("text-xs text-ink-3")
                .children(model.inspecting ? "Reading file details…" : ""),
            ),
        )

      const manyPrompt = many
        ? h.section
            .class(
              "flex flex-col gap-2 rounded-[var(--radius-card)] border border-accent/30 bg-accent-soft px-4 py-3 shadow-card sm:flex-row sm:items-center sm:justify-between",
            )
            .attr("data-testid", "job-run-many-prompt")
            .attr("role", "status")
            .children(
              h.div
                .class("flex min-w-0 flex-col gap-0.5")
                .children(
                  h.p.class("m-0 text-sm font-medium text-ink").children("Run on many files"),
                  h.p
                    .class("m-0 text-xs leading-relaxed text-ink-3")
                    .children(
                      `${model.files.length} files will run as a background stack with these options. You can keep working while they finish.`,
                    ),
                ),
              Button(h, {
                variant: "primary",
                size: "md",
                shape: "compact",
                props: { disabled: running || !ready || model.creatingStack },
                onPress: Message.Run(),
              })
                .attr("data-testid", "job-run-many")
                .children(model.creatingStack ? "Starting stack…" : "Run on many files"),
            )
        : null

      const progressCard = running
        ? Progress(h, {
            props: { value: model.progress, valueText: model.stage },
            view: (progress) =>
              progress
                .root(
                  h.div
                    .class(
                      "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card px-4 py-3 shadow-card",
                    )
                    .attr("data-testid", "job-progress"),
                )
                .children(
                  h.div
                    .class("flex items-center justify-between gap-3")
                    .children(
                      h.p
                        .class("m-0 text-sm font-medium text-ink")
                        .children(model.stage.length > 0 ? model.stage : meta.primaryAction),
                      h.span
                        .class("shrink-0 font-mono text-xs text-ink-3")
                        .children(`${Math.round(model.progress)}%`),
                    ),
                  progress
                    .track(h.div.class("h-1.5 w-full overflow-hidden rounded-full bg-surface-2"))
                    .children(
                      progress.indicator(
                        h.div
                          .class("h-full rounded-full bg-accent transition-[width] duration-200")
                          .attr("style", `width:${Math.max(0, Math.min(100, model.progress))}%`),
                      ),
                    ),
                  h.div.class("flex justify-end").children(
                    Button(h, {
                      variant: "secondary",
                      size: "sm",
                      shape: "compact",
                      onPress: Message.Cancel(),
                    })
                      .attr("data-testid", "job-cancel")
                      .children("Cancel"),
                  ),
                ),
          })
        : null

      const failureNotice =
        model.status === "failed"
          ? h.div
              .class(
                "flex flex-col gap-2 rounded-[var(--radius-card)] border border-bad/40 bg-bad/5 px-4 py-3",
              )
              .attr("role", "alert")
              .attr("data-testid", "job-failure")
              .children(
                h.p.class("m-0 text-sm font-medium text-bad").children("The job did not finish."),
                h.p.class("m-0 text-sm text-ink-2").children(model.error ?? "Unknown error."),
                h.div.class("flex flex-wrap items-center gap-2").children(
                  Button(h, {
                    variant: "primary",
                    size: "sm",
                    shape: "compact",
                    onPress: Message.Run(),
                  })
                    .attr("data-testid", "job-retry")
                    .children("Retry"),
                  h.span.class("text-xs text-ink-3").children("Your staged files are still here."),
                ),
              )
          : model.status === "cancelled"
            ? h.div
                .class(
                  "flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-warn/30 bg-warn/10 px-4 py-3",
                )
                .attr("role", "status")
                .attr("data-testid", "job-cancelled")
                .children(
                  h.p
                    .class("m-0 text-sm text-ink-2")
                    .children("Cancelled. Your staged files and options are still here."),
                  Button(h, {
                    variant: "secondary",
                    size: "sm",
                    shape: "compact",
                    onPress: Message.Run(),
                  }).children("Run again"),
                )
            : null

      const resultCard =
        completed && result !== undefined
          ? h.section
              .class(
                "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
              )
              .attr("data-testid", "job-result")
              .children(
                h.div.class("flex flex-wrap items-center justify-between gap-2").children(
                  h.h2.class("m-0 text-base font-semibold text-ink").children("Result"),
                  h.div.class("flex flex-wrap items-center gap-2").children(
                    outputFileCount(result) > 1
                      ? Button(h, {
                          variant: "secondary",
                          size: "sm",
                          shape: "compact",
                          props: { disabled: model.zipping || model.deskBusy },
                          onPress: Message.DownloadZip(),
                        })
                          .attr("data-testid", "job-download-zip")
                          .children(model.zipping ? "Zipping…" : "Download all (ZIP)")
                      : null,
                    Button(h, {
                      variant: "secondary",
                      size: "sm",
                      shape: "compact",
                      props: { disabled: model.deskBusy || model.zipping },
                      onPress: Message.SaveDesk(),
                    })
                      .attr("data-testid", "job-save-desk")
                      .children(model.deskBusy ? "Saving…" : "Save to Desk"),
                    Button(h, {
                      variant: "quiet",
                      size: "sm",
                      shape: "compact",
                      onPress: Message.StartOver(),
                    })
                      .class("border border-hairline bg-card")
                      .attr("data-testid", "job-start-over")
                      .children("Start over"),
                  ),
                ),
                model.zipNote === null
                  ? null
                  : h.p
                      .class("m-0 text-xs text-ink-3")
                      .attr("role", "status")
                      .children(model.zipNote),
                model.deskNote === null
                  ? null
                  : h.p
                      .class("m-0 text-xs text-ink-3")
                      .attr("role", "status")
                      .attr("data-testid", "job-desk-note")
                      .children(model.deskNote),
                result.primaryText === undefined
                  ? null
                  : h.p
                      .class("m-0 text-sm leading-relaxed text-ink-2")
                      .children(result.primaryText),
                ResultBlocks(h, result, {
                  fileUrl: (block) =>
                    model.outputUrls[outputKey(block.name, block.mime, block.data.size)],
                }),
                ChainBar(h, {
                  current: presetSlug,
                  out: tool?.io?.out ?? null,
                  onChoose: (slug) => Message.ChainChosen({ slug }),
                  onSave: () => Message.ChainSaved(),
                  note: null,
                }),
              )
          : null

      const visibleFields = Object.entries(meta.fields).filter(
        ([key, field]) =>
          !locked.has(key) && field.advanced !== true && isVisible(field, model.raw),
      )
      const advancedFields = Object.entries(meta.fields).filter(
        ([key, field]) =>
          !locked.has(key) && field.advanced === true && isVisible(field, model.raw),
      )
      const zeroFileJob = minFiles === 0 && visibleFields.length + advancedFields.length > 0
      const showEmptyOptions = zeroFileJob && !staged && model.status === "idle"
      const grouped = new Map<string, ReadonlyArray<readonly [string, FieldSpec]>>()
      for (const entry of visibleFields) {
        const group = entry[1].group ?? ""
        const members = grouped.get(group)
        if (members === undefined) grouped.set(group, [entry])
        else grouped.set(group, [...members, entry])
      }

      const renderField = ([key, field]: readonly [string, FieldSpec]) =>
        FieldControl(h, {
          name: key,
          spec: field,
          value: model.raw[key],
          issues,
          disabled: running,
          onChange: (value) => Message.FieldChanged({ field: key, value }),
        })

      const optionsContent = h.div.class("flex flex-col gap-4").children(
        h.div.class("flex items-center justify-between gap-2").children(
          h.h2.class("m-0 text-base font-semibold text-ink").children("Options"),
          Button(h, {
            variant: "quiet",
            size: "sm",
            shape: "compact",
            props: { disabled: running },
            onPress: Message.ResetOptions(),
          })
            .class("border border-hairline bg-card")
            .children("Reset"),
        ),
        ...[...grouped.entries()].map(([group, entries]) =>
          h.div
            .key(group.length === 0 ? "ungrouped" : group)
            .class("flex flex-col gap-3")
            .children(
              group.length === 0
                ? null
                : h.h3
                    .class(
                      "m-0 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3",
                    )
                    .children(group),
              ...entries.map(renderField),
            ),
        ),
        advancedFields.length === 0
          ? null
          : h.details
              .class("group rounded-[var(--radius-field)] border border-hairline bg-card-2")
              .children(
                h.summary
                  .class(
                    "flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-ink-2",
                  )
                  .children(
                    h.span.children("More options"),
                    h.span
                      .class("font-mono text-[11px] text-ink-3")
                      .children(String(advancedFields.length)),
                  ),
                h.div
                  .class("flex flex-col gap-3 border-t border-hairline p-3")
                  .children(...advancedFields.map(renderField)),
              ),
        primaryButton("job-panel-run"),
      )

      const optionsPanel = h.aside
        .class(
          Html.classNames(
            "job-options z-40 flex-col gap-3 border border-hairline bg-canvas p-4 shadow-card lg:static lg:z-auto lg:flex lg:w-72 lg:max-h-none lg:rounded-[var(--radius-card)] lg:border",
            model.optionsOpen
              ? "fixed inset-x-0 bottom-0 flex max-h-[75dvh] overflow-y-auto rounded-t-[var(--radius-card)] border-t p-4 shadow-pop"
              : "hidden",
          ),
        )
        .attr("aria-label", "Job options")
        .attr("data-testid", "job-options")
        .children(
          optionsContent,
          h.div.class("flex justify-end lg:hidden").children(
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              onPress: Message.CloseOptions(),
            }).children("Close options"),
          ),
        )

      const backdrop = model.optionsOpen
        ? h.div
            .class("fixed inset-0 z-30 bg-ink/20 lg:hidden")
            .attr("aria-hidden", "true")
            .on("click", Message.CloseOptions())
        : null

      const mobileBar =
        staged || showEmptyOptions
          ? h.div
              .class(
                "fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-hairline bg-canvas/95 px-3 py-2 backdrop-blur-md lg:hidden",
              )
              .attr("data-testid", "job-mobile-bar")
              .children(
                Button(h, {
                  variant: "secondary",
                  size: "lg",
                  shape: "compact",
                  onPress: Message.ToggleOptions(),
                })
                  .class("flex-1")
                  .attr("data-testid", "job-options-toggle")
                  .children(model.optionsOpen ? "Hide options" : "Options"),
                h.div.class("flex-1").children(primaryButton("job-mobile-run")),
              )
          : null

      const emptyBody = h.div.class("flex min-w-0 flex-col gap-3").children(emptyState)
      const body =
        !staged && model.status === "idle"
          ? showEmptyOptions
            ? h.div
                .class("grid gap-4 pb-20 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:pb-0")
                .children(emptyBody, optionsPanel)
            : h.div.class("flex flex-col gap-3").children(emptyState)
          : h.div
              .class("grid gap-4 pb-20 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:pb-0")
              .children(
                h.div
                  .class("flex min-w-0 flex-col gap-3")
                  .children(
                    filesSection,
                    manyPrompt,
                    notice,
                    progressCard,
                    failureNotice,
                    resultCard,
                  ),
                optionsPanel,
              )

      return h.div.class("job-host").children(
        header,
        h.div
          .class("tool-workspace mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6")
          .attr("data-testid", "tool-workspace")
          .attr("data-job-host", pageSlug)
          .children(body),
        StatusLine(h, {
          label: status.label,
          tone: status.tone,
        }),
        backdrop,
        mobileBar,
      )
    },
  })

  return Component.provide(JobHostView, () =>
    Layer.mergeAll(
      ToolPipelineDispatch.layer({
        toolSlug: pageSlug,
        engineId: tool?.engineId ?? "native",
        timeoutMs: TOOL_TIMEOUT_MS,
      }),
      InspectJobFiles.layer(definition),
      CreateStack.layer,
    ),
  )
}
