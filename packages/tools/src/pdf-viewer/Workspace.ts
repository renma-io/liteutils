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
import { closePdf, openPdf, type OpenedPdf } from "../_shared/pdfRender.ts"
import { exportPage, pageFor, renderPreview, type ViewerPage } from "./viewer.ts"

let opened: OpenedPdf | undefined
let previewUrl: string | undefined

const releasePreview = (): void => {
  if (previewUrl !== undefined) URL.revokeObjectURL(previewUrl)
  previewUrl = undefined
}

const publishPreview = (page: ViewerPage): ViewerPage => {
  releasePreview()
  previewUrl = page.url
  return page
}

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
  page: Schema.Finite,
  pages: Schema.Finite,
  zoom: Schema.Finite,
  dpi: Schema.Finite,
  outputName: Schema.String,
  previewUrl: Schema.NullOr(Schema.String),
  width: Schema.Finite,
  height: Schema.Finite,
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Opened: {
    page: Schema.Finite,
    pages: Schema.Finite,
    width: Schema.Finite,
    height: Schema.Finite,
    url: Schema.String,
  },
  OpenFailed: { message: Schema.String },
  PageChanged: { page: Schema.Finite },
  ZoomChanged: { zoom: Schema.Finite },
  DpiChanged: { dpi: Schema.Finite },
  NameChanged: { value: Schema.String },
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

const OpenDocument = Command.make(
  "PdfViewerOpen",
  { args: { file: Schema.instanceOf(File), page: Schema.Finite } },
  ({ file, page }) =>
    Effect.tryPromise({
      try: async () => {
        await closePdf(opened)
        opened = await openPdf(file)
        const shown = pageFor(page, opened.document.numPages)
        const preview = await renderPreview(opened.document, shown, 100)
        return publishPreview(preview)
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be opened.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.OpenFailed({ message: failure.message }),
        onSuccess: (preview) =>
          Message.Opened({
            page: preview.page,
            pages: preview.pages,
            width: preview.width,
            height: preview.height,
            url: preview.url,
          }),
      }),
    ),
)

const RenderPage = Command.make(
  "PdfViewerRenderPage",
  { args: { page: Schema.Finite, zoom: Schema.Finite } },
  ({ page, zoom }) =>
    Effect.tryPromise({
      try: async () => {
        if (opened === undefined) throw new Error("The PDF is not open.")
        const shown = pageFor(page, opened.document.numPages)
        return publishPreview(await renderPreview(opened.document, shown, zoom))
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "That page could not be rendered.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.OpenFailed({ message: failure.message }),
        onSuccess: (preview) =>
          Message.Opened({
            page: preview.page,
            pages: preview.pages,
            width: preview.width,
            height: preview.height,
            url: preview.url,
          }),
      }),
    ),
)

const ExportViewerPage = Command.make(
  "PdfViewerExport",
  {
    args: {
      file: Schema.instanceOf(File),
      page: Schema.Finite,
      dpi: Schema.Finite,
      outputName: Schema.String,
    },
  },
  ({ file, page, dpi, outputName }) =>
    Effect.tryPromise({
      try: () =>
        exportPage(file, page, dpi, outputName, () => undefined, new AbortController().signal),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The page could not be exported.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.ExportFailed({ message: failure.message }),
        onSuccess: (result) => Message.Exported({ result }),
      }),
    ),
)

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" && value.length > 0 ? value : fallback
}

const actionsFor = (model: Model, screenshot: boolean): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.pages < 1
  return [
    {
      id: "previous",
      label: "Previous page",
      ...(model.page <= 1 || unavailable
        ? { disabledReason: "This is the first page" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "next",
      label: "Next page",
      ...(unavailable || model.page >= model.pages
        ? { disabledReason: "This is the last page" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "export",
      label: model.exporting ? "Exporting…" : screenshot ? "Save page PNG" : "Export current page",
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add a PDF first" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Opening the PDF", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting page PNG", tone: "busy" }
  if (model.pages < 1) return { text: "Add a PDF to view", tone: "idle" }
  return {
    text: `Page ${model.page} of ${model.pages} · preview ${model.width} × ${model.height} · ${model.zoom}%`,
    tone: "idle",
  }
}

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
  text: string,
  tone: WorkspaceStatusTone,
  screenshot: boolean,
) =>
  step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model, screenshot)] }),
    Events.StatusChanged({ text, tone }),
  )

export default Html.component({
  name: "PdfViewer",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const screenshot = $.props.presetSlug === "pdf-screenshot"
    const model: Model = {
      page: initialNumber($.props.values, "page", 1),
      pages: 0,
      zoom: 100,
      dpi: initialNumber($.props.values, "dpi", 150),
      outputName: initialString(
        $.props.values,
        "outputName",
        screenshot ? "screenshot.png" : "page.png",
      ),
      previewUrl: null,
      width: 0,
      height: 0,
      loading: file !== undefined,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model)
      : $.set(model).run(OpenDocument.make({ file, page: model.page }))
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
    const screenshot = $.props.presetSlug === "pdf-screenshot"
    switch (message._tag) {
      case "Opened": {
        const next = {
          ...$.model,
          page: message.page,
          pages: message.pages,
          width: message.width,
          height: message.height,
          previewUrl: message.url,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle", screenshot)
      }
      case "OpenFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error", screenshot)
      }
      case "PageChanged": {
        if ($.model.pages < 1) return $.model
        const page = pageFor(message.page, $.model.pages)
        const next = { ...$.model, page }
        return withState(
          $.set(next).run(RenderPage.make({ page, zoom: next.zoom })),
          next,
          statusFor(next).text,
          "busy",
          screenshot,
        )
      }
      case "ZoomChanged": {
        const zoom = Math.max(25, Math.min(300, Math.round(message.zoom)))
        const next = { ...$.model, zoom }
        return withState(
          $.set(next).run(RenderPage.make({ page: next.page, zoom })),
          next,
          statusFor(next).text,
          "busy",
          screenshot,
        )
      }
      case "DpiChanged": {
        const dpi = Math.max(36, Math.min(600, Math.round(message.dpi)))
        const next = { ...$.model, dpi }
        return withState($.set(next), next, statusFor(next).text, "idle", screenshot)
      }
      case "NameChanged": {
        const next = { ...$.model, outputName: message.value }
        return withState($.set(next), next, statusFor(next).text, "idle", screenshot)
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "previous") {
          if (base.page <= 1) return $.set(base)
          const page = base.page - 1
          const next = { ...base, page }
          return withState(
            $.set(next).run(RenderPage.make({ page, zoom: next.zoom })),
            next,
            statusFor(next).text,
            "busy",
            screenshot,
          )
        }
        if (message.action === "next") {
          if (base.page >= base.pages) return $.set(base)
          const page = base.page + 1
          const next = { ...base, page }
          return withState(
            $.set(next).run(RenderPage.make({ page, zoom: next.zoom })),
            next,
            statusFor(next).text,
            "busy",
            screenshot,
          )
        }
        if (message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged PDF is no longer available." }
          return withState($.set(next), next, next.error, "error", screenshot)
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            ExportViewerPage.make({
              file,
              page: exporting.page,
              dpi: exporting.dpi,
              outputName: exporting.outputName,
            }),
          ),
          exporting,
          "Exporting page PNG",
          "busy",
          screenshot,
        )
      }
      case "Exported": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "page.png"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next, screenshot)] }),
          Events.StatusChanged({ text: `Exported ${name}`, tone: "done" }),
        )
      }
      case "ExportFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error", screenshot)
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const ready = !model.loading && model.pages > 0
    const disabled = model.loading || model.exporting
    const screenshot = h.props.presetSlug === "pdf-screenshot"

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 flex flex-wrap items-center gap-2 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-pdf-error")
            .children(model.error)

    const preview =
      model.previewUrl === null
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children(
              model.loading ? "Rendering the first page…" : "The page preview is not ready.",
            )
        : h.div
            .class(
              "relative overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface-2",
            )
            .attr("data-testid", "workspace-pdf-preview")
            .children(
              h.img
                .class("mx-auto block h-auto max-w-full")
                .attr("src", model.previewUrl)
                .attr(
                  "alt",
                  `Page ${model.page} of ${model.pages}${file === undefined ? "" : ` of ${file.name}`}`,
                ),
            )

    const pageInput = h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
      h.span.children("Page"),
      h.input
        .class(
          "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
        )
        .attr("type", "number")
        .attr("min", "1")
        .attr("max", String(Math.max(1, model.pages)))
        .attr("data-testid", "workspace-page-input")
        .value(String(model.page))
        .on("input", ({ value: next }) => {
          const parsed = Number(next)
          return Number.isFinite(parsed) ? Message.PageChanged({ page: parsed }) : undefined
        }),
    )

    const zoom = h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
      h.span
        .class("flex items-baseline justify-between gap-3")
        .children(
          h.span.children("Preview zoom"),
          h.span.class("font-mono text-[11px] text-ink-2").children(`${model.zoom}%`),
        ),
      h.input
        .class("w-full accent-[var(--accent)]")
        .attr("type", "range")
        .attr("min", "25")
        .attr("max", "300")
        .attr("step", "25")
        .attr("data-testid", "workspace-zoom")
        .value(String(model.zoom))
        .on("input", ({ value: next }) => Message.ZoomChanged({ zoom: Number(next) })),
    )

    const dpi = h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
      h.span.children("Export resolution"),
      h.input
        .class(
          "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
        )
        .attr("type", "number")
        .attr("min", "36")
        .attr("max", "600")
        .attr("step", "6")
        .attr("data-testid", "workspace-pdf-dpi")
        .value(String(model.dpi))
        .on("input", ({ value: next }) => {
          const parsed = Number(next)
          return Number.isFinite(parsed) ? Message.DpiChanged({ dpi: parsed }) : undefined
        }),
    )

    const name = h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
      h.span.children("File name"),
      h.input
        .class(
          "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
        )
        .attr("type", "text")
        .attr("data-testid", "workspace-pdf-name")
        .value(model.outputName)
        .on("input", ({ value: next }) => Message.NameChanged({ value: next })),
    )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-viewer")
      .children(
        h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
          h.div
            .class("flex min-w-0 flex-col gap-0.5")
            .children(
              h.h2
                .class("m-0 truncate text-base font-semibold text-ink")
                .children(file?.name ?? "PDF viewer"),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  ready
                    ? `Page ${model.page} of ${model.pages} · ${model.width} × ${model.height} preview`
                    : "Choose a PDF to render its first page",
                ),
            ),
          h.div.class("flex flex-wrap items-center gap-2").children(
            h.button
              .class(
                "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
              )
              .attr("type", "button")
              .attr("data-testid", "workspace-page-prev")
              .attr("disabled", disabled || model.page <= 1 ? "" : undefined)
              .on("click", Message.Invoked({ action: "previous", nonce: -2 }))
              .children("Previous"),
            h.button
              .class(
                "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
              )
              .attr("type", "button")
              .attr("data-testid", "workspace-page-next")
              .attr("disabled", disabled || model.page >= model.pages ? "" : undefined)
              .on("click", Message.Invoked({ action: "next", nonce: -2 }))
              .children("Next"),
          ),
        ),
        error,
        h.div
          .class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]")
          .children(
            preview,
            h.div
              .class(
                "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
              )
              .children(pageInput, zoom, dpi, name),
          ),
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            screenshot
              ? "The screenshot is the page currently shown. The PDF stays in this tab and is never uploaded; the export is a raster PNG, not a searchable copy."
              : "The viewer renders each page locally. Text selection, forms and links are not part of this preview; use the PDF tools when you need to edit the document itself.",
          ),
      )
  },
})
