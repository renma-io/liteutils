import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import {
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { closePdf, openPdf, type OpenedPdf, renderPdfPage } from "../_shared/pdfRender.ts"

const SLIDE_DPI = 120

let opened: OpenedPdf | undefined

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
  startPage: Schema.Finite,
  background: Schema.String,
  showPageNumber: Schema.Boolean,
  page: Schema.Finite,
  pages: Schema.Finite,
  previewUrl: Schema.NullOr(Schema.String),
  loading: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Opened: {
    page: Schema.Finite,
    pages: Schema.Finite,
    url: Schema.String,
  },
  OpenFailed: { message: Schema.String },
  SlideRendered: { page: Schema.Finite, url: Schema.String },
  RenderFailed: { message: Schema.String },
  PageRequested: { page: Schema.Finite },
  BackgroundChanged: { value: Schema.String },
  PageNumberChanged: { value: Schema.Boolean },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  FullscreenFailed: { message: Schema.String },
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

const clampPage = (page: number, pages: number): number =>
  Math.min(Math.max(1, pages), Math.max(1, Math.trunc(page)))

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" ? value : fallback
}

const initialBoolean = (values: Props["values"], key: string, fallback: boolean): boolean => {
  const value = values[key]
  return typeof value === "boolean" ? value : fallback
}

const OpenSlide = Command.make(
  "PdfPresentationOpen",
  { args: { file: Schema.instanceOf(File), page: Schema.Finite } },
  ({ file, page }) =>
    Effect.tryPromise({
      try: async () => {
        await closePdf(opened)
        opened = await openPdf(file)
        const pages = opened.document.numPages
        const target = clampPage(page, pages)
        const rendered = await renderPdfPage(opened.document, target, SLIDE_DPI)
        return { pages, page: target, url: rendered.canvas.toDataURL("image/png") }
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
        onSuccess: ({ pages, page: shown, url }) => Message.Opened({ page: shown, pages, url }),
      }),
    ),
)

const RenderSlide = Command.make(
  "PdfPresentationRender",
  { args: { page: Schema.Finite } },
  ({ page }) =>
    Effect.tryPromise({
      try: async () => {
        if (opened === undefined) throw new Error("Open a PDF first.")
        const rendered = await renderPdfPage(opened.document, page, SLIDE_DPI)
        return { page, url: rendered.canvas.toDataURL("image/png") }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The slide could not be rendered.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.RenderFailed({ message: failure.message }),
        onSuccess: ({ page: shown, url }) => Message.SlideRendered({ page: shown, url }),
      }),
    ),
)

const ToggleFullscreen = Command.make("PdfPresentationFullscreen", {}, () =>
  Effect.tryPromise({
    try: async () => {
      if (document.fullscreenElement === null) {
        await document.documentElement.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
      return document.fullscreenElement !== null
    },
    catch: (cause) => ({
      message:
        cause instanceof Error && cause.message.trim().length > 0
          ? cause.message
          : "The browser did not enter full screen.",
    }),
  }).pipe(
    Effect.match({
      onFailure: (failure) => Message.FullscreenFailed({ message: failure.message }),
      onSuccess: () => Message.Ignored(),
    }),
  ),
)

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => [
  {
    id: "fullscreen",
    label: "Full screen",
    primary: true,
    ...(model.loading || model.pages < 1 ? { disabledReason: "Add a PDF first" } : {}),
  },
]

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Rendering the slide", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.pages < 1) return { text: "Add a PDF to present", tone: "idle" }
  return {
    text: `${model.page} / ${model.pages} · Arrow keys turn pages`,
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

const backgroundClass = (background: string): string =>
  background === "light" ? "bg-[#E9E4DA]" : "bg-[#141210]"

export default Html.component({
  name: "PdfPresentation",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const model: Model = {
      startPage: initialNumber($.props.values, "startPage", 1),
      background: initialString($.props.values, "background", "dark"),
      showPageNumber: initialBoolean($.props.values, "showPageNumber", true),
      page: 0,
      pages: 0,
      previewUrl: null,
      loading: file !== undefined,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model).emit(
          Events.ActionsChanged({ actions: [...actionsFor(model)] }),
          Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
        )
      : $.set(model)
          .run(OpenSlide.make({ file, page: model.startPage }))
          .emit(
            Events.ActionsChanged({ actions: [...actionsFor(model)] }),
            Events.StatusChanged({ text: "Reading the PDF", tone: "busy" }),
          )
  },
  subscriptions: ({ model, props }) => {
    const invoke = props.invoke
    const invoked =
      invoke === null || invoke.nonce === model.lastInvoke
        ? []
        : [
            Subscription.make("invoke", invoke.nonce, () =>
              Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
            ),
          ]
    const keys = HtmlSubscription.onDocument("keydown", ({ key, editable }) => {
      if (editable) return Message.Ignored()
      if (key === "ArrowRight" || key === "PageDown" || key === " ") {
        return Message.PageRequested({ page: model.page + 1 })
      }
      if (key === "ArrowLeft" || key === "PageUp") {
        return Message.PageRequested({ page: model.page - 1 })
      }
      if (key === "Home") return Message.PageRequested({ page: 1 })
      if (key === "End") return Message.PageRequested({ page: Number.MAX_SAFE_INTEGER })
      return Message.Ignored()
    })
    return [...invoked, keys]
  },
  update: ($, message) => {
    switch (message._tag) {
      case "Opened": {
        const next = {
          ...$.model,
          page: message.page,
          pages: message.pages,
          previewUrl: message.url,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "OpenFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "SlideRendered": {
        if (message.page !== $.model.page) return $.model
        const next = { ...$.model, previewUrl: message.url, loading: false, error: null }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "RenderFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "PageRequested": {
        if ($.model.pages < 1) return $.model
        const page = clampPage(message.page, $.model.pages)
        if (page === $.model.page && $.model.previewUrl !== null) return $.model
        const next = { ...$.model, page, loading: true, error: null }
        return withState(
          $.set(next).run(RenderSlide.make({ page })),
          next,
          `Rendering slide ${page}`,
          "busy",
        )
      }
      case "BackgroundChanged":
        return message.value === "light" || message.value === "dark"
          ? $.set({ ...$.model, background: message.value })
          : $.model
      case "PageNumberChanged":
        return $.set({ ...$.model, showPageNumber: message.value })
      case "Invoked": {
        const next = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "fullscreen") return $.set(next)
        return withState(
          $.set(next).run(ToggleFullscreen.make({})),
          next,
          "Toggling full screen",
          "idle",
        )
      }
      case "FullscreenFailed": {
        const next = { ...$.model, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const slide =
      model.previewUrl === null
        ? h.div
            .class(
              "grid min-h-[320px] place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 text-center text-sm text-ink-3",
            )
            .children(model.loading ? "Rendering the slide…" : "Drop a PDF to present it.")
        : h.div
            .class(
              "relative flex min-h-[320px] items-center justify-center overflow-hidden rounded-[var(--radius-card)] p-4 shadow-card",
              backgroundClass(model.background),
            )
            .attr("data-testid", "workspace-slide")
            .children(
              h.img
                .class("max-h-[68vh] w-auto max-w-full object-contain")
                .attr("src", model.previewUrl)
                .attr("alt", `Slide ${model.page} of ${model.pages}`)
                .attr("data-testid", "workspace-slide-image"),
              model.showPageNumber
                ? h.span
                    .class(
                      "pointer-events-none absolute bottom-3 right-4 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white",
                    )
                    .attr("data-testid", "workspace-slide-number")
                    .children(`${model.page} / ${model.pages}`)
                : null,
            )

    const control = (
      label: string,
      action: "first" | "previous" | "next" | "last",
      disabled: boolean,
    ) =>
      h.button
        .class(
          "inline-flex h-10 min-w-10 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40",
        )
        .attr("type", "button")
        .attr("data-testid", `workspace-slide-${action}`)
        .attr("disabled", disabled ? "" : undefined)
        .on("click", () =>
          Message.PageRequested({
            page:
              action === "first"
                ? 1
                : action === "last"
                  ? Number.MAX_SAFE_INTEGER
                  : action === "previous"
                    ? model.page - 1
                    : model.page + 1,
          }),
        )
        .children(label)

    const pageInput = h.label
      .class("flex items-center gap-2 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Page"),
        h.input
          .class(
            "h-10 w-20 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "1")
          .attr("max", String(Math.max(1, model.pages)))
          .attr("step", "1")
          .attr("data-testid", "workspace-slide-page")
          .value(String(model.page))
          .on("input", ({ value }) => {
            const parsed = Number(value)
            return Number.isFinite(parsed) ? Message.PageRequested({ page: parsed }) : undefined
          }),
      )

    const backgroundButton = (value: "dark" | "light", label: string) => {
      const selected = model.background === value
      return h.button
        .class(
          "h-9 rounded-[var(--radius-field)] border px-3 text-xs font-medium",
          selected
            ? "border-accent bg-accent-soft text-ink"
            : "border-hairline bg-card text-ink-3 hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", selected ? "true" : "false")
        .attr("data-testid", `workspace-slide-background-${value}`)
        .on("click", Message.BackgroundChanged({ value }))
        .children(label)
    }

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-slide-error")
            .children(model.error)

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-presentation")
      .children(
        h.div
          .class("flex min-w-0 flex-wrap items-end justify-between gap-3")
          .children(
            h.div
              .class("flex min-w-0 flex-col gap-0.5")
              .children(
                h.h2
                  .class("m-0 truncate text-base font-semibold text-ink")
                  .children(file?.name ?? "PDF Presentation"),
                h.p
                  .class("m-0 text-xs text-ink-3")
                  .children(
                    model.pages > 0
                      ? `${model.pages} slide${model.pages === 1 ? "" : "s"} · use the arrow keys`
                      : "A local slideshow; nothing is uploaded",
                  ),
              ),
            h.div
              .class("flex items-center gap-2")
              .children(backgroundButton("dark", "Dark"), backgroundButton("light", "Light")),
          ),
        error,
        slide,
        h.div
          .class("flex flex-wrap items-center gap-2")
          .children(
            control("First", "first", model.loading || model.page <= 1),
            control("Previous", "previous", model.loading || model.page <= 1),
            pageInput,
            control("Next", "next", model.loading || model.page >= model.pages),
            control("Last", "last", model.loading || model.page >= model.pages),
          ),
      )
  },
})
