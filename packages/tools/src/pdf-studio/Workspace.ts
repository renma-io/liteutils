import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  B,
  type Result,
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { closePdf, openPdf, type OpenedPdf, renderPdfPage } from "../_shared/pdfRender.ts"
import {
  exportStudioPdf,
  type StudioPageEntry,
  type StudioSource,
} from "../_shared/pdfStudioExport.ts"

const MAX_THUMBS = 48
const THUMB_DPI = 36
const PREVIEW_DPI = 96

const StudioFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  pageCount: Schema.Finite,
})
type StudioFile = typeof StudioFile.Type

const PageCard = Schema.Struct({
  id: Schema.String,
  fileId: Schema.String,
  sourcePage: Schema.Finite,
  rotation: Schema.Finite,
  thumb: Schema.NullOr(Schema.String),
})
type PageCard = typeof PageCard.Type

const Props = Schema.Struct({
  presetSlug: Schema.String,
  values: Schema.Record(Schema.String, Schema.Unknown),
  staged: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      size: Schema.Finite,
      mime: Schema.String,
      file: Schema.instanceOf(File),
    }),
  ),
  invoke: Schema.NullOr(
    Schema.Struct({
      action: Schema.String,
      nonce: Schema.Finite,
    }),
  ),
})
type Props = typeof Props.Type

const Model = Schema.Struct({
  files: Schema.Array(StudioFile),
  pages: Schema.Array(PageCard),
  selectedId: Schema.NullOr(Schema.String),
  previewUrl: Schema.NullOr(Schema.String),
  previewPageId: Schema.NullOr(Schema.String),
  outputName: Schema.String,
  nextCopy: Schema.Finite,
  loading: Schema.Boolean,
  previewing: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Loaded: {
    files: Schema.Array(StudioFile),
    pages: Schema.Array(PageCard),
    previewUrl: Schema.NullOr(Schema.String),
  },
  LoadFailed: { message: Schema.String },
  PageSelected: { id: Schema.String },
  PreviewRendered: { pageId: Schema.String, url: Schema.String },
  PreviewFailed: { message: Schema.String },
  PageRotated: {},
  PageMoved: { delta: Schema.Finite },
  PageDeleted: {},
  PageDuplicated: {},
  OutputNameChanged: { value: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Exported: { result: Schema.Unknown },
  ExportFailed: { message: Schema.String },
})
type Message = typeof Message.Type

const Events = UiSchema.TaggedEnum({
  ActionsChanged: {
    actions: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        label: Schema.String,
        primary: Schema.optional(Schema.Boolean),
        disabledReason: Schema.optional(Schema.String),
      }),
    ),
  },
  StatusChanged: {
    text: Schema.String,
    tone: Schema.Literals(["idle", "busy", "done", "error"]),
  },
  OutputsReady: { blocks: Schema.Array(Schema.Unknown) },
})

let openedById = new Map<string, OpenedPdf>()

const closeAll = async (): Promise<void> => {
  for (const document of openedById.values()) await closePdf(document)
  openedById = new Map()
}

const LoadStudio = Command.make(
  "PdfStudioLoad",
  {
    args: {
      sources: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          file: Schema.instanceOf(File),
        }),
      ),
      max: Schema.Finite,
    },
  },
  ({ sources, max }) =>
    Effect.tryPromise({
      try: async () => {
        await closeAll()
        const files: Array<StudioFile> = []
        const pages: Array<PageCard> = []
        let rendered = 0
        const limit = Math.max(1, Math.trunc(max))
        try {
          for (const source of sources) {
            const opened = await openPdf(source.file)
            openedById.set(source.id, opened)
            const count = opened.document.numPages
            files.push({ id: source.id, name: source.file.name, pageCount: count })
            for (let index = 0; index < count; index += 1) {
              let thumb: string | null = null
              if (rendered < limit) {
                const page = await renderPdfPage(opened.document, index + 1, THUMB_DPI)
                thumb = page.canvas.toDataURL("image/png")
                rendered += 1
              }
              pages.push({
                id: `${source.id}-${index}`,
                fileId: source.id,
                sourcePage: index,
                rotation: 0,
                thumb,
              })
            }
          }
        } catch (cause) {
          await closeAll()
          throw cause
        }
        const first = sources[0]
        const openedFirst = first === undefined ? undefined : openedById.get(first.id)
        const previewUrl =
          openedFirst === undefined || openedFirst.document.numPages < 1
            ? null
            : (await renderPdfPage(openedFirst.document, 1, PREVIEW_DPI)).canvas.toDataURL(
                "image/png",
              )
        return { files, pages, previewUrl }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDFs could not be opened.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ files, pages, previewUrl }) => Message.Loaded({ files, pages, previewUrl }),
      }),
    ),
)

const RenderPage = Command.make(
  "PdfStudioPreview",
  { args: { pageId: Schema.String, fileId: Schema.String, page: Schema.Finite } },
  ({ pageId, fileId, page }) =>
    Effect.tryPromise({
      try: async () => {
        const opened = openedById.get(fileId)
        if (opened === undefined) throw new Error("That source PDF is no longer open.")
        const rendered = await renderPdfPage(opened.document, page, PREVIEW_DPI)
        return { pageId, url: rendered.canvas.toDataURL("image/png") }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The page preview could not be rendered.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.PreviewFailed({ message: failure.message }),
        onSuccess: ({ pageId, url }) => Message.PreviewRendered({ pageId, url }),
      }),
    ),
)

const ExportStudio = Command.make(
  "PdfStudioExport",
  {
    args: {
      sources: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          file: Schema.instanceOf(File),
        }),
      ),
      pages: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          fileId: Schema.String,
          sourcePage: Schema.Finite,
          rotation: Schema.Finite,
        }),
      ),
      outputName: Schema.String,
    },
  },
  ({ sources, pages, outputName }) =>
    Effect.tryPromise({
      try: () =>
        exportStudioPdf(
          sources as ReadonlyArray<StudioSource>,
          pages as ReadonlyArray<StudioPageEntry>,
          outputName,
          () => undefined,
          new AbortController().signal,
        ),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The combined PDF could not be exported.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.ExportFailed({ message: failure.message }),
        onSuccess: (result) => Message.Exported({ result }),
      }),
    ),
)

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" ? value : fallback
}

const selectedIndex = (model: Model): number =>
  model.selectedId === null ? -1 : model.pages.findIndex((page) => page.id === model.selectedId)

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => [
  {
    id: "export",
    label: model.exporting ? "Exporting…" : "Export",
    primary: true,
    ...(model.loading || model.pages.length === 0
      ? { disabledReason: "Add PDFs first" }
      : model.exporting
        ? { disabledReason: "Export in progress" }
        : {}),
  },
]

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading PDFs", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting PDF", tone: "busy" }
  if (model.previewing) return { text: "Rendering the page", tone: "busy" }
  if (model.pages.length === 0) return { text: "Add PDFs to combine", tone: "idle" }
  const index = selectedIndex(model)
  return {
    text: `${model.pages.length} pages · ${model.files.length} PDF${model.files.length === 1 ? "" : "s"}${index < 0 ? "" : ` · editing page ${index + 1}`}`,
    tone: "idle",
  }
}

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
  text: string,
  tone: WorkspaceStatusTone,
) =>
  step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model)] }),
    Events.StatusChanged({ text, tone }),
  )

export default Html.component({
  name: "PdfStudio",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const sources = $.props.staged.map((file) => ({ id: file.id, file: file.file }))
    const model: Model = {
      files: [],
      pages: [],
      selectedId: null,
      previewUrl: null,
      previewPageId: null,
      outputName: initialString($.props.values, "outputName", "studio.pdf"),
      nextCopy: 1,
      loading: sources.length > 0,
      previewing: false,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return sources.length === 0
      ? $.set(model).emit(
          Events.ActionsChanged({ actions: [...actionsFor(model)] }),
          Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
        )
      : $.set(model)
          .run(LoadStudio.make({ sources, max: MAX_THUMBS }))
          .emit(
            Events.ActionsChanged({ actions: [...actionsFor(model)] }),
            Events.StatusChanged({ text: "Reading PDFs", tone: "busy" }),
          )
  },
  subscriptions: ({ model, props }) => {
    const invoke = props.invoke
    if (invoke === null || invoke.nonce === model.lastInvoke) return []
    return [
      Subscription.make("invoke", invoke.nonce, () =>
        Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
      ),
    ]
  },
  update: ($, message) => {
    switch (message._tag) {
      case "Loaded": {
        const first = message.pages[0]
        const next = {
          ...$.model,
          files: [...message.files],
          pages: [...message.pages],
          selectedId: first?.id ?? null,
          previewUrl: message.previewUrl,
          previewPageId: first?.id ?? null,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "PageSelected": {
        const page = $.model.pages.find((candidate) => candidate.id === message.id)
        if (page === undefined) return $.model
        const next = { ...$.model, selectedId: page.id }
        if ($.model.previewPageId === page.id) {
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        const previewing = { ...next, previewing: true, error: null }
        return withState(
          $.set(previewing).run(
            RenderPage.make({ pageId: page.id, fileId: page.fileId, page: page.sourcePage + 1 }),
          ),
          previewing,
          "Rendering the page",
          "busy",
        )
      }
      case "PreviewRendered": {
        if ($.model.selectedId !== message.pageId) return $.model
        const next = {
          ...$.model,
          previewUrl: message.url,
          previewPageId: message.pageId,
          previewing: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "PreviewFailed": {
        const next = { ...$.model, previewing: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "PageRotated": {
        const index = selectedIndex($.model)
        if (index < 0) return $.model
        const pages = $.model.pages.map((page, position) =>
          position === index ? { ...page, rotation: (page.rotation + 90) % 360 } : page,
        )
        const next = { ...$.model, pages }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "PageMoved": {
        const index = selectedIndex($.model)
        const target = index + Math.trunc(message.delta)
        if (index < 0 || target < 0 || target >= $.model.pages.length) return $.model
        const pages = [...$.model.pages]
        const [page] = pages.splice(index, 1)
        if (page === undefined) return $.model
        pages.splice(target, 0, page)
        const next = { ...$.model, pages }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "PageDeleted": {
        const index = selectedIndex($.model)
        if (index < 0) return $.model
        const pages = $.model.pages.filter((_page, position) => position !== index)
        const selected = pages[Math.min(index, pages.length - 1)]
        const next = {
          ...$.model,
          pages,
          selectedId: selected?.id ?? null,
          previewUrl: selected === undefined ? null : $.model.previewUrl,
          previewPageId: selected === undefined ? null : $.model.previewPageId,
        }
        if (selected === undefined) {
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        if (next.previewPageId === selected.id && next.previewUrl !== null) {
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        const previewing = { ...next, previewing: true, error: null }
        return withState(
          $.set(previewing).run(
            RenderPage.make({
              pageId: selected.id,
              fileId: selected.fileId,
              page: selected.sourcePage + 1,
            }),
          ),
          previewing,
          "Rendering the page",
          "busy",
        )
      }
      case "PageDuplicated": {
        const index = selectedIndex($.model)
        const page = $.model.pages[index]
        if (page === undefined) return $.model
        const copy: PageCard = { ...page, id: `copy-${$.model.nextCopy}` }
        const pages = [...$.model.pages]
        pages.splice(index + 1, 0, copy)
        const next = {
          ...$.model,
          pages,
          nextCopy: $.model.nextCopy + 1,
          selectedId: copy.id,
        }
        return withState(
          $.set({ ...next, previewing: true, error: null }).run(
            RenderPage.make({
              pageId: copy.id,
              fileId: copy.fileId,
              page: copy.sourcePage + 1,
            }),
          ),
          { ...next, previewing: true },
          "Rendering the page",
          "busy",
        )
      }
      case "OutputNameChanged":
        return $.set({ ...$.model, outputName: message.value })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        if (base.pages.length === 0) {
          const next = { ...base, error: "Keep at least one page before exporting." }
          return withState($.set(next), next, next.error, "error")
        }
        const sources = $.props.staged.map((file) => ({ id: file.id, file: file.file }))
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            ExportStudio.make({
              sources,
              pages: exporting.pages.map((page) => ({
                id: page.id,
                fileId: page.fileId,
                sourcePage: page.sourcePage,
                rotation: page.rotation,
              })),
              outputName: exporting.outputName,
            }),
          ),
          exporting,
          "Exporting PDF",
          "busy",
        )
      }
      case "Exported": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "studio.pdf"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: `Exported ${name}`, tone: "done" }),
        )
      }
      case "ExportFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const index = selectedIndex(model)
    const selected = index < 0 ? undefined : model.pages[index]
    const fileIndex = (fileId: string): number =>
      model.files.findIndex((file) => file.id === fileId)

    const card = (page: PageCard, position: number) => {
      const isSelected = page.id === model.selectedId
      const source = fileIndex(page.fileId)
      return h.button
        .key(page.id)
        .class(
          "relative flex min-h-24 flex-col items-center gap-1 rounded-[var(--radius-field)] border p-1 text-center",
          isSelected ? "border-accent bg-accent-soft" : "border-hairline bg-card hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", isSelected ? "true" : "false")
        .attr("data-testid", `workspace-studio-page-${position}`)
        .on("click", Message.PageSelected({ id: page.id }))
        .children(
          page.thumb === null
            ? h.span
                .class("grid h-20 w-16 place-items-center bg-card-2 text-[10px] text-ink-3")
                .children("No preview")
            : h.img
                .class("h-20 w-16 object-contain")
                .attr("src", page.thumb)
                .attr("alt", `Page ${position + 1}`),
          h.span
            .class("text-[11px] font-medium text-ink-3")
            .children(`${position + 1}${source < 0 ? "" : ` · F${source + 1}`}`),
          page.rotation === 0
            ? null
            : h.span
                .class(
                  "absolute right-1 top-1 rounded bg-ink px-1 text-[10px] font-semibold text-white",
                )
                .children(`${page.rotation}°`),
        )
    }

    const tool = (label: string, testId: string, reason: string | undefined, message: Message) =>
      h.button
        .class(
          "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-2.5 text-xs font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40",
        )
        .attr("type", "button")
        .attr("data-testid", testId)
        .attr("disabled", reason === undefined ? undefined : "")
        .attr("title", reason)
        .on("click", message)
        .children(label)

    const preview =
      model.previewUrl === null
        ? h.div
            .class(
              "grid min-h-72 place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children(model.loading ? "Reading the PDFs…" : "Drop PDFs to combine them.")
        : h.img
            .class(
              "mx-auto block max-h-[560px] w-auto max-w-full rounded-[var(--radius-card)] border border-hairline bg-white object-contain shadow-card",
            )
            .attr("src", model.previewUrl)
            .attr("alt", `Preview of page ${index + 1}`)
            .attr("data-testid", "workspace-studio-preview")

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-studio-error")
            .children(model.error)

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-studio")
      .children(
        h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
          h.div
            .class("flex min-w-0 flex-col gap-0.5")
            .children(
              h.h2.class("m-0 truncate text-base font-semibold text-ink").children("PDF Studio"),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  model.pages.length > 0
                    ? `${model.files.length} PDF${model.files.length === 1 ? "" : "s"} · ${model.pages.length} page${model.pages.length === 1 ? "" : "s"} · the card order is the output order`
                    : "A local page studio; nothing is uploaded",
                ),
            ),
          h.label.class("flex w-40 flex-col gap-1 text-xs font-medium text-ink-3").children(
            h.span.children("Output name"),
            h.input
              .class(
                "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
              )
              .attr("type", "text")
              .attr("data-testid", "workspace-studio-output-name")
              .value(model.outputName)
              .on("input", ({ value }) => Message.OutputNameChanged({ value })),
          ),
        ),
        model.files.length === 0
          ? null
          : h.ul.class("m-0 flex list-none flex-wrap gap-1 p-0").children(
              ...model.files.map((file, position) =>
                h.li
                  .key(file.id)
                  .class(
                    "rounded-full border border-hairline bg-card px-2.5 py-1 text-[11px] text-ink-3",
                  )
                  .children(`F${position + 1} · ${file.name} · ${file.pageCount} pages`),
              ),
            ),
        error,
        h.div
          .class("grid gap-4 lg:grid-cols-[190px_minmax(0,1fr)]")
          .children(
            h.div
              .class("flex max-h-[620px] flex-col gap-2 overflow-auto pr-1")
              .children(
                model.pages.length === 0
                  ? h.p.class("m-0 text-xs text-ink-3").children("Pages will appear here.")
                  : h.div.class("grid grid-cols-2 gap-2").children(...model.pages.map(card)),
              ),
            h.div
              .class("flex min-w-0 flex-col gap-3")
              .children(
                h.div
                  .class("flex flex-wrap items-end gap-2")
                  .children(
                    tool(
                      "←",
                      "workspace-studio-move-left",
                      index <= 0 ? "No page to the left" : undefined,
                      Message.PageMoved({ delta: -1 }),
                    ),
                    tool(
                      "→",
                      "workspace-studio-move-right",
                      index < 0 || index >= model.pages.length - 1
                        ? "No page to the right"
                        : undefined,
                      Message.PageMoved({ delta: 1 }),
                    ),
                    tool(
                      "Rotate",
                      "workspace-studio-rotate",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageRotated(),
                    ),
                    tool(
                      "Duplicate",
                      "workspace-studio-duplicate",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageDuplicated(),
                    ),
                    tool(
                      "Delete",
                      "workspace-studio-delete",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageDeleted(),
                    ),
                  ),
                preview,
              ),
          ),
      )
  },
})
