import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { SortableList } from "effect/ui/kit"
import {
  B,
  type Result,
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { organizePdfFile } from "./organize.ts"

const MAX_THUMBNAILS = 80
const THUMBNAIL_DPI = 36

const Page = Schema.Struct({
  page: Schema.Finite,
  thumb: Schema.NullOr(Schema.String),
})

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
  pages: Schema.Array(Page),
  order: Schema.Array(Schema.Finite),
  outputName: Schema.String,
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  PagesLoaded: { pages: Schema.Array(Page) },
  LoadFailed: { message: Schema.String },
  Reordered: { from: Schema.Finite, to: Schema.Finite },
  Removed: { page: Schema.Finite },
  ResetOrder: {},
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

const LoadPages = Command.make(
  "PdfOrganizerLoadPages",
  { args: { file: Schema.instanceOf(File), max: Schema.Finite } },
  ({ file, max }) =>
    Effect.tryPromise({
      try: async () => {
        const { closePdf, openPdf, renderPdfPage } = await import("../_shared/pdfRender.ts")
        const opened = await openPdf(file)
        try {
          const pageCount = opened.document.numPages
          const pages: Array<{ page: number; thumb: string | null }> = Array.from(
            { length: pageCount },
            (_, index) => ({ page: index + 1, thumb: null }),
          )
          const limit = Math.min(pageCount, Math.max(1, Math.trunc(max)))
          for (let index = 0; index < limit; index += 1) {
            const rendered = await renderPdfPage(opened.document, index + 1, THUMBNAIL_DPI)
            const thumb = rendered.canvas.toDataURL("image/png")
            pages[index] = { page: index + 1, thumb }
          }
          return { pages }
        } finally {
          await closePdf(opened)
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF pages could not be read.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ pages }) => Message.PagesLoaded({ pages }),
      }),
    ),
)

const ExportPdf = Command.make(
  "PdfOrganizerExport",
  {
    args: {
      file: Schema.instanceOf(File),
      order: Schema.Array(Schema.Finite),
      outputName: Schema.String,
    },
  },
  ({ file, order, outputName }) =>
    Effect.tryPromise({
      try: () => organizePdfFile(file, order, outputName),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be exported.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.ExportFailed({ message: failure.message }),
        onSuccess: (result) => Message.Exported({ result }),
      }),
    ),
)

const originalOrder = (pages: Model["pages"]): number[] => pages.map((page) => page.page)

const sameOrder = (left: ReadonlyArray<number>, right: ReadonlyArray<number>): boolean =>
  left.length === right.length && left.every((page, index) => page === right[index])

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const original = sameOrder(model.order, originalOrder(model.pages))
  return [
    {
      id: "reset",
      label: "Reset order",
      ...(original
        ? { disabledReason: "Pages are already in the original order" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "export",
      label: model.exporting ? "Exporting…" : "Export",
      primary: true,
      ...(model.order.length === 0
        ? { disabledReason: "Keep at least one page" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading pages", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting PDF", tone: "busy" }
  if (model.pages.length === 0) return { text: "Add a PDF to start", tone: "idle" }
  return {
    text: `${model.order.length} of ${model.pages.length} page${model.pages.length === 1 ? "" : "s"} · drag to reorder`,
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

const initialOutputName = (values: Props["values"]): string => {
  const value = values["outputName"]
  return typeof value === "string" && value.trim().length > 0 ? value : "organized.pdf"
}

export default Html.component({
  name: "PdfOrganizer",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const model: Model = {
      pages: [],
      order: [],
      outputName: initialOutputName($.props.values),
      loading: file !== undefined,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model)
      : $.set(model).run(LoadPages.make({ file, max: MAX_THUMBNAILS }))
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
        const next = {
          ...$.model,
          pages: [...message.pages],
          order: originalOrder(message.pages),
          loading: false,
          error: null,
        }
        return withState(
          $.set(next),
          next,
          `${next.pages.length} page${next.pages.length === 1 ? "" : "s"} · drag to reorder`,
          "idle",
        )
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "Reordered": {
        if (message.from === message.to) return $.model
        const order = [...$.model.order]
        const [moved] = order.splice(message.from, 1)
        if (moved === undefined) return $.model
        order.splice(message.to, 0, moved)
        const next = { ...$.model, order }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "Removed": {
        const order = $.model.order.filter((page) => page !== message.page)
        const next = { ...$.model, order }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "ResetOrder": {
        const next = { ...$.model, order: originalOrder($.model.pages) }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "OutputNameChanged":
        return $.set({ ...$.model, outputName: message.value })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "reset") {
          const next = { ...base, order: originalOrder(base.pages) }
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        if (message.action !== "export") return $.set(base)
        if (base.order.length === 0) {
          const next = { ...base, error: "Keep at least one page before exporting." }
          return withState($.set(next), next, next.error, "error")
        }
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged PDF is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            ExportPdf.make({
              file,
              order: exporting.order.map((page) => page - 1),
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
        const name = file?.kind === "file" ? file.name : "organized.pdf"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({
            text: `Exported ${next.order.length} page${next.order.length === 1 ? "" : "s"} to ${name}`,
            tone: "done",
          }),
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
    const thumbFor = (page: number): string | null =>
      model.pages.find((candidate) => candidate.page === page)?.thumb ?? null
    const original = sameOrder(model.order, originalOrder(model.pages))
    const disabled = model.loading || model.exporting

    const heading = h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
      h.div
        .class("flex min-w-0 flex-col gap-0.5")
        .children(
          h.h2
            .class("m-0 truncate text-base font-semibold text-ink")
            .children(file?.name ?? "Page organizer"),
          h.p
            .class("m-0 text-xs text-ink-3")
            .children(
              `${model.pages.length} page${model.pages.length === 1 ? "" : "s"} · ${model.order.length} kept · drag a page by its handle, or use the keyboard`,
            ),
        ),
      h.div.class("flex flex-wrap items-end gap-2").children(
        h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
          h.span.children("Output name"),
          h.input
            .class(
              "h-9 w-44 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
            )
            .attr("type", "text")
            .attr("data-testid", "workspace-output-name")
            .value(model.outputName)
            .on("input", ({ value }) => Message.OutputNameChanged({ value })),
        ),
        h.button
          .class(
            "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
          )
          .attr("type", "button")
          .attr("data-testid", "workspace-reset-order")
          .attr("disabled", disabled || original ? "" : undefined)
          .on("click", Message.ResetOrder())
          .children("Reset order"),
      ),
    )

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 flex flex-wrap items-center gap-2 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-error")
            .children(model.error)

    const grid =
      model.order.length === 0
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-8 text-center text-sm text-ink-3",
            )
            .children("Every page was deleted. Reset order, or choose another PDF.")
        : SortableList(h, {
            props: {
              items: model.order.map((page) => String(page)),
              disabled,
            },
            onEmit: ({ from, to }) => Message.Reordered({ from, to }),
            view: (sortable) =>
              h.div.class("flex flex-col gap-2").children(
                sortable
                  .list(
                    h.ul
                      .class(
                        "m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4",
                      )
                      .attr("data-testid", "workspace-page-grid"),
                  )
                  .children(
                    ...model.order.map((page) => {
                      const thumb = thumbFor(page)
                      return sortable
                        .item({ element: h.li, id: String(page) })
                        .class(
                          "flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-card shadow-card",
                        )
                        .attr("data-testid", "workspace-page")
                        .attr("data-page-number", String(page))
                        .children(
                          h.div
                            .class("relative aspect-[3/4] bg-surface-2")
                            .children(
                              thumb === null
                                ? h.div
                                    .class(
                                      "grid h-full place-items-center px-2 text-center text-xs text-ink-3",
                                    )
                                    .children(`Page ${page}`)
                                : h.img
                                    .class("h-full w-full object-contain")
                                    .attr("src", thumb)
                                    .attr("alt", `Preview of page ${page}`)
                                    .attr("loading", "lazy")
                                    .attr("decoding", "async"),
                              h.span
                                .class(
                                  "absolute left-2 top-2 rounded-full bg-canvas/90 px-2 py-0.5 font-mono text-[10px] font-medium text-ink-2",
                                )
                                .children(`Page ${page}`),
                            ),
                          h.div
                            .class(
                              "flex items-center justify-between gap-1 border-t border-hairline px-2 py-1.5",
                            )
                            .children(
                              sortable
                                .handle({
                                  element: h.button
                                    .class(
                                      "grid size-8 place-items-center rounded-md text-ink-3 hover:bg-surface aria-pressed:bg-surface",
                                    )
                                    .attr("type", "button")
                                    .attr("aria-label", `Reorder page ${page}`),
                                  id: String(page),
                                })
                                .children(h.span.attr("aria-hidden", "true").children("⠿")),
                              h.button
                                .class(
                                  "min-h-8 rounded-md px-2 text-xs font-medium text-ink-3 hover:bg-surface hover:text-bad disabled:cursor-not-allowed disabled:opacity-50",
                                )
                                .attr("type", "button")
                                .attr("aria-label", `Remove page ${page}`)
                                .attr("data-testid", "workspace-remove-page")
                                .attr("disabled", disabled ? "" : undefined)
                                .on("click", Message.Removed({ page }))
                                .children("Delete"),
                            ),
                        )
                    }),
                  ),
                sortable
                  .status(h.div.class("sr-only"))
                  .children(
                    sortable.announcement === undefined
                      ? ""
                      : `Moved page ${sortable.announcement.id} to position ${sortable.announcement.position} of ${sortable.announcement.count}.`,
                  ),
              ),
          })

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-organizer")
      .children(
        heading,
        error,
        grid,
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            "The editor keeps every page in this tab. Export writes a new PDF; the original file is unchanged.",
          ),
      )
  },
})
