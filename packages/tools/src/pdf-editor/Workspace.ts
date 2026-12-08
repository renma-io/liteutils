import { Effect, Option, Schema, Stream } from "effect"
import { Command, Component, Renderer, Subscription, UiSchema } from "effect/ui"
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
  exportEditedPdf,
  type EditorNote,
  type EditorPageEntry,
} from "../_shared/pdfEditorExport.ts"

const MAX_THUMBS = 60
const THUMB_DPI = 36
const PREVIEW_DPI = 96
const MAX_NOTES = 200

const PageCard = Schema.Struct({
  id: Schema.String,
  sourcePage: Schema.Finite,
  rotation: Schema.Finite,
  thumb: Schema.NullOr(Schema.String),
})
type PageCard = typeof PageCard.Type

const Note = Schema.Struct({
  id: Schema.String,
  pageId: Schema.String,
  x: Schema.Finite,
  y: Schema.Finite,
  text: Schema.String,
  fontSize: Schema.Finite,
  color: Schema.String,
  background: Schema.Boolean,
})
type Note = typeof Note.Type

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
  pages: Schema.Array(PageCard),
  notes: Schema.Array(Note),
  selectedId: Schema.NullOr(Schema.String),
  previewUrl: Schema.NullOr(Schema.String),
  previewPageId: Schema.NullOr(Schema.String),
  noteText: Schema.String,
  noteSize: Schema.Finite,
  noteColor: Schema.String,
  noteBackground: Schema.Boolean,
  outputName: Schema.String,
  pageCount: Schema.Finite,
  nextCopy: Schema.Finite,
  nextNote: Schema.Finite,
  loading: Schema.Boolean,
  previewing: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  PagesLoaded: {
    pages: Schema.Array(PageCard),
    pageCount: Schema.Finite,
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
  NoteClick: { x: Schema.Finite, y: Schema.Finite },
  NotePlaced: { pageId: Schema.String, x: Schema.Finite, y: Schema.Finite },
  NoteRemoved: { id: Schema.String },
  NoteTextChanged: { value: Schema.String },
  NoteSizeChanged: { value: Schema.Finite },
  NoteColorChanged: { value: Schema.String },
  NoteBackgroundChanged: { value: Schema.Boolean },
  OutputNameChanged: { value: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Exported: { result: Schema.Unknown },
  ExportFailed: { message: Schema.String },
  Ignored: {},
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

const PreviewRef = Html.ref("PdfEditorPreview", "img")

let opened: OpenedPdf | undefined

const LoadPages = Command.make(
  "PdfEditorLoadPages",
  { args: { file: Schema.instanceOf(File), max: Schema.Finite } },
  ({ file, max }) =>
    Effect.tryPromise({
      try: async () => {
        await closePdf(opened)
        opened = await openPdf(file)
        const count = opened.document.numPages
        const limit = Math.min(count, Math.max(1, Math.trunc(max)))
        const pages: Array<PageCard> = []
        for (let index = 0; index < limit; index += 1) {
          const rendered = await renderPdfPage(opened.document, index + 1, THUMB_DPI)
          pages.push({
            id: `p${index}`,
            sourcePage: index,
            rotation: 0,
            thumb: rendered.canvas.toDataURL("image/png"),
          })
        }
        for (let index = limit; index < count; index += 1) {
          pages.push({ id: `p${index}`, sourcePage: index, rotation: 0, thumb: null })
        }
        if (count < 1) return { pages, pageCount: count, previewUrl: null }
        const preview = await renderPdfPage(opened.document, 1, PREVIEW_DPI)
        return { pages, pageCount: count, previewUrl: preview.canvas.toDataURL("image/png") }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be opened.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ pages, pageCount, previewUrl }) =>
          Message.PagesLoaded({ pages, pageCount, previewUrl }),
      }),
    ),
)

const RenderPage = Command.make(
  "PdfEditorPreview",
  { args: { pageId: Schema.String, page: Schema.Finite } },
  ({ pageId, page }) =>
    Effect.tryPromise({
      try: async () => {
        if (opened === undefined) throw new Error("Open a PDF first.")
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

const PlaceNote = Command.make(
  "PdfEditorPlaceNote",
  {
    args: {
      ref: Renderer.Ref,
      x: Schema.Finite,
      y: Schema.Finite,
      pageId: Schema.String,
    },
  },
  ({ ref, x, y, pageId }) =>
    Renderer.Refs.use((refs) => refs.lookup(ref)).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.succeed(Message.Ignored()),
          onSome: (element) =>
            Html.Host.useSync((host) => {
              const box = host.measure(element)
              if (box.width <= 0 || box.height <= 0) return Message.Ignored()
              return Message.NotePlaced({
                pageId,
                x: Math.min(1, Math.max(0, (x - box.x) / box.width)),
                y: Math.min(1, Math.max(0, (y - box.y) / box.height)),
              })
            }),
        }),
      ),
    ),
)

const ExportEdited = Command.make(
  "PdfEditorExport",
  {
    args: {
      file: Schema.instanceOf(File),
      pages: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          sourcePage: Schema.Finite,
          rotation: Schema.Finite,
        }),
      ),
      notes: Schema.Array(Note),
      outputName: Schema.String,
    },
  },
  ({ file, pages, notes, outputName }) =>
    Effect.tryPromise({
      try: () =>
        exportEditedPdf(
          file,
          pages as ReadonlyArray<EditorPageEntry>,
          notes as ReadonlyArray<EditorNote>,
          outputName,
          () => undefined,
          new AbortController().signal,
        ),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The edited PDF could not be exported.",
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

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialBoolean = (values: Props["values"], key: string, fallback: boolean): boolean => {
  const value = values[key]
  return typeof value === "boolean" ? value : fallback
}

const selectedIndex = (model: Model): number =>
  model.selectedId === null ? -1 : model.pages.findIndex((page) => page.id === model.selectedId)

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => [
  {
    id: "export",
    label: model.exporting ? "Exporting…" : "Export",
    primary: true,
    ...(model.loading || model.pages.length === 0
      ? { disabledReason: "Add a PDF first" }
      : model.exporting
        ? { disabledReason: "Export in progress" }
        : {}),
  },
]

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading PDF", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting PDF", tone: "busy" }
  if (model.previewing) return { text: "Rendering the page", tone: "busy" }
  if (model.pages.length === 0) return { text: "Add a PDF to edit", tone: "idle" }
  const index = selectedIndex(model)
  return {
    text: `${model.pages.length} page${model.pages.length === 1 ? "" : "s"} · ${model.notes.length} note${model.notes.length === 1 ? "" : "s"}${index < 0 ? "" : ` · editing page ${index + 1}`}`,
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
  name: "PdfEditor",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const model: Model = {
      pages: [],
      notes: [],
      selectedId: null,
      previewUrl: null,
      previewPageId: null,
      noteText: initialString($.props.values, "noteText", "Reviewed"),
      noteSize: initialNumber($.props.values, "noteSize", 14),
      noteColor: initialString($.props.values, "noteColor", "#B42318"),
      noteBackground: initialBoolean($.props.values, "noteBackground", true),
      outputName: initialString($.props.values, "outputName", "edited.pdf"),
      pageCount: 0,
      nextCopy: 1,
      nextNote: 1,
      loading: file !== undefined,
      previewing: false,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model).emit(
          Events.ActionsChanged({ actions: [...actionsFor(model)] }),
          Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
        )
      : $.set(model)
          .run(LoadPages.make({ file, max: MAX_THUMBS }))
          .emit(
            Events.ActionsChanged({ actions: [...actionsFor(model)] }),
            Events.StatusChanged({ text: "Reading PDF", tone: "busy" }),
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
      case "PagesLoaded": {
        const first = message.pages[0]
        const next = {
          ...$.model,
          pages: [...message.pages],
          pageCount: message.pageCount,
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
          $.set(previewing).run(RenderPage.make({ pageId: page.id, page: page.sourcePage + 1 })),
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
        const deleted = $.model.pages[index]
        const pages = $.model.pages.filter((_page, position) => position !== index)
        const notes = $.model.notes.filter((note) => note.pageId !== deleted?.id)
        const selected = pages[Math.min(index, pages.length - 1)]
        const next = {
          ...$.model,
          pages,
          notes,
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
            RenderPage.make({ pageId: selected.id, page: selected.sourcePage + 1 }),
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
        const copy: PageCard = {
          ...page,
          id: `copy-${$.model.nextCopy}`,
        }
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
            RenderPage.make({ pageId: copy.id, page: copy.sourcePage + 1 }),
          ),
          { ...next, previewing: true },
          "Rendering the page",
          "busy",
        )
      }
      case "NoteClick": {
        const pageId = $.model.selectedId
        if (pageId === null) return $.model
        return $.set($.model).run(
          PlaceNote.make({ ref: PreviewRef, x: message.x, y: message.y, pageId }),
        )
      }
      case "NotePlaced": {
        if ($.model.selectedId !== message.pageId) return $.model
        if ($.model.noteText.trim().length === 0) {
          const next = { ...$.model, error: "Type a note first." }
          return withState($.set(next), next, next.error, "error")
        }
        if ($.model.notes.length >= MAX_NOTES) {
          const next = {
            ...$.model,
            error: `That is already ${MAX_NOTES} notes. Export and start a new edit.`,
          }
          return withState($.set(next), next, next.error, "error")
        }
        const note: Note = {
          id: `n${$.model.nextNote}`,
          pageId: message.pageId,
          x: message.x,
          y: message.y,
          text: $.model.noteText,
          fontSize: $.model.noteSize,
          color: $.model.noteColor,
          background: $.model.noteBackground,
        }
        const next = {
          ...$.model,
          notes: [...$.model.notes, note],
          nextNote: $.model.nextNote + 1,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "NoteRemoved": {
        const next = { ...$.model, notes: $.model.notes.filter((note) => note.id !== message.id) }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "NoteTextChanged":
        return $.set({ ...$.model, noteText: message.value })
      case "NoteSizeChanged":
        return Number.isFinite(message.value)
          ? $.set({ ...$.model, noteSize: Math.min(48, Math.max(8, message.value)) })
          : $.model
      case "NoteColorChanged":
        return $.set({ ...$.model, noteColor: message.value })
      case "NoteBackgroundChanged":
        return $.set({ ...$.model, noteBackground: message.value })
      case "OutputNameChanged":
        return $.set({ ...$.model, outputName: message.value })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged PDF is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.pages.length === 0) {
          const next = { ...base, error: "Keep at least one page before exporting." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            ExportEdited.make({
              file,
              pages: exporting.pages.map((page) => ({
                id: page.id,
                sourcePage: page.sourcePage,
                rotation: page.rotation,
              })),
              notes: exporting.notes,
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
        const name = file?.kind === "file" ? file.name : "edited.pdf"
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
    const file = h.props.staged[0]
    const index = selectedIndex(model)
    const selected = index < 0 ? undefined : model.pages[index]
    const pageNotes = model.notes.filter((note) => note.pageId === selected?.id)
    const disabled = model.loading || model.exporting || model.previewing

    const card = (page: PageCard, position: number) => {
      const isSelected = page.id === model.selectedId
      return h.button
        .key(page.id)
        .class(
          "relative flex min-h-24 flex-col items-center gap-1 rounded-[var(--radius-field)] border p-1 text-center",
          isSelected ? "border-accent bg-accent-soft" : "border-hairline bg-card hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", isSelected ? "true" : "false")
        .attr("data-testid", `workspace-editor-page-${position}`)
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
          h.span.class("text-[11px] font-medium text-ink-3").children(String(position + 1)),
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

    const noteInput = h.label
      .class("flex min-w-40 flex-1 flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Note"),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "text")
          .attr("data-testid", "workspace-editor-note-text")
          .value(model.noteText)
          .on("input", ({ value }) => Message.NoteTextChanged({ value })),
      )

    const sizeInput = h.label
      .class("flex w-24 flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Size"),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "8")
          .attr("max", "48")
          .attr("step", "1")
          .attr("data-testid", "workspace-editor-note-size")
          .value(String(model.noteSize))
          .on("input", ({ value }) => {
            const parsed = Number(value)
            return Number.isFinite(parsed) ? Message.NoteSizeChanged({ value: parsed }) : undefined
          }),
      )

    const colorInput = h.label
      .class("flex w-14 flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Ink"),
        h.input
          .class("h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card p-1")
          .attr("type", "color")
          .attr("data-testid", "workspace-editor-note-color")
          .value(model.noteColor)
          .on("input", ({ value }) => Message.NoteColorChanged({ value })),
      )

    const backgroundInput = h.label
      .class("flex items-center gap-2 text-xs font-medium text-ink-3")
      .children(
        h.input
          .attr("type", "checkbox")
          .attr("data-testid", "workspace-editor-note-background")
          .attr("checked", model.noteBackground ? "" : undefined)
          .on("change", ({ checked }) => Message.NoteBackgroundChanged({ value: checked })),
        h.span.children("Light box"),
      )

    const preview =
      model.previewUrl === null
        ? h.div
            .class(
              "grid min-h-72 place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children(model.loading ? "Reading the PDF…" : "Drop a PDF to edit it.")
        : h.div.class("relative mx-auto max-w-full").children(
            h.img
              .ref(PreviewRef)
              .class(
                "block max-h-[560px] w-auto max-w-full cursor-crosshair rounded-[var(--radius-card)] border border-hairline bg-white object-contain shadow-card",
              )
              .attr("src", model.previewUrl)
              .attr("alt", `Preview of page ${index + 1}`)
              .attr("data-testid", "workspace-editor-preview")
              .on("click", ({ x, y }) => Message.NoteClick({ x, y })),
            ...pageNotes.map((note, noteIndex) =>
              h.span
                .key(note.id)
                .class(
                  "pointer-events-none absolute grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-[10px] font-semibold text-white shadow",
                )
                .style({ left: `${note.x * 100}%`, top: `${note.y * 100}%` })
                .attr("title", note.text)
                .children(String(noteIndex + 1)),
            ),
          )

    const noteList =
      model.notes.length === 0
        ? h.p.class("m-0 text-xs text-ink-3").children("No notes yet. Click the page to place one.")
        : h.ul.class("m-0 flex list-none flex-col gap-1 p-0").children(
            ...model.notes.map((note) => {
              const pagePosition = model.pages.findIndex((page) => page.id === note.pageId)
              return h.li
                .key(note.id)
                .class(
                  "flex min-h-9 items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card px-2 py-1 text-xs text-ink-2",
                )
                .children(
                  h.span
                    .class("min-w-0 truncate")
                    .children(
                      `${pagePosition < 0 ? "Page ?" : `Page ${pagePosition + 1}`} · ${note.text}`,
                    ),
                  h.button
                    .class(
                      "inline-flex h-7 shrink-0 items-center rounded border border-hairline px-2 text-[11px] font-medium text-ink-3 hover:bg-surface",
                    )
                    .attr("type", "button")
                    .attr("data-testid", `workspace-editor-remove-${note.id}`)
                    .on("click", Message.NoteRemoved({ id: note.id }))
                    .children("Remove"),
                )
            }),
          )

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-editor-error")
            .children(model.error)

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-editor")
      .children(
        h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
          h.div
            .class("flex min-w-0 flex-col gap-0.5")
            .children(
              h.h2
                .class("m-0 truncate text-base font-semibold text-ink")
                .children(file?.name ?? "PDF Editor"),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  model.pages.length > 0
                    ? `${model.pages.length} page${model.pages.length === 1 ? "" : "s"} · click a card to edit it`
                    : "A local editor; nothing is uploaded",
                ),
            ),
          h.label.class("flex w-40 flex-col gap-1 text-xs font-medium text-ink-3").children(
            h.span.children("Output name"),
            h.input
              .class(
                "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
              )
              .attr("type", "text")
              .attr("data-testid", "workspace-editor-output-name")
              .value(model.outputName)
              .on("input", ({ value }) => Message.OutputNameChanged({ value })),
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
                  : model.pages.map(card),
              ),
            h.div
              .class("flex min-w-0 flex-col gap-3")
              .children(
                h.div
                  .class("flex flex-wrap items-end gap-2")
                  .children(
                    tool(
                      "←",
                      "workspace-editor-move-left",
                      index <= 0 ? "No page to the left" : undefined,
                      Message.PageMoved({ delta: -1 }),
                    ),
                    tool(
                      "→",
                      "workspace-editor-move-right",
                      index < 0 || index >= model.pages.length - 1
                        ? "No page to the right"
                        : undefined,
                      Message.PageMoved({ delta: 1 }),
                    ),
                    tool(
                      "Rotate",
                      "workspace-editor-rotate",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageRotated(),
                    ),
                    tool(
                      "Duplicate",
                      "workspace-editor-duplicate",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageDuplicated(),
                    ),
                    tool(
                      "Delete",
                      "workspace-editor-delete",
                      selected === undefined ? "Select a page first" : undefined,
                      Message.PageDeleted(),
                    ),
                  ),
                h.div
                  .class("flex flex-wrap items-end gap-2")
                  .children(noteInput, sizeInput, colorInput, backgroundInput),
                preview,
                h.div
                  .class("flex flex-col gap-1")
                  .children(
                    h.p
                      .class("m-0 text-xs font-semibold uppercase tracking-wide text-ink-3")
                      .children("Notes"),
                    noteList,
                  ),
              ),
          ),
      )
  },
})
