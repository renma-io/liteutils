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
import { closePdf, openPdf, renderPdfPage } from "../_shared/pdfRender.ts"
import { signPdfFile } from "./sign.ts"

const POSITIONS = [
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom center"],
  ["bottom-right", "Bottom right"],
  ["top-left", "Top left"],
  ["top-center", "Top center"],
  ["top-right", "Top right"],
  ["center", "Center"],
] as const
const STYLES = ["italic", "print"] as const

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
  signature: Schema.String,
  page: Schema.Finite,
  position: Schema.String,
  size: Schema.Finite,
  style: Schema.String,
  line: Schema.Boolean,
  includeDate: Schema.Boolean,
  color: Schema.String,
  outputName: Schema.String,
  pageCount: Schema.Finite,
  previewPage: Schema.Finite,
  previewUrl: Schema.NullOr(Schema.String),
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  PreviewLoaded: {
    pageCount: Schema.Finite,
    previewPage: Schema.Finite,
    previewUrl: Schema.String,
  },
  PreviewFailed: { message: Schema.String },
  SignatureChanged: { value: Schema.String },
  PageChanged: { value: Schema.Finite },
  PositionChanged: { value: Schema.String },
  SizeChanged: { value: Schema.Finite },
  StyleChanged: { value: Schema.String },
  LineChanged: { value: Schema.Boolean },
  DateChanged: { value: Schema.Boolean },
  ColorChanged: { value: Schema.String },
  OutputNameChanged: { value: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Signed: { result: Schema.Unknown },
  SignFailed: { message: Schema.String },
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

const LoadPreview = Command.make(
  "PdfSignPreview",
  { args: { file: Schema.instanceOf(File), page: Schema.Finite } },
  ({ file, page }) =>
    Effect.tryPromise({
      try: async () => {
        const opened = await openPdf(file)
        try {
          const pageCount = opened.document.numPages
          const requested = Math.trunc(page)
          const resolved = requested < 0 ? pageCount + requested + 1 : requested
          const previewPage = resolved >= 1 && resolved <= pageCount ? resolved : 1
          const rendered = await renderPdfPage(opened.document, previewPage, 72)
          return {
            pageCount,
            previewPage,
            previewUrl: rendered.canvas.toDataURL("image/png"),
          }
        } finally {
          await closePdf(opened)
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF page could not be rendered.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.PreviewFailed({ message: failure.message }),
        onSuccess: ({ pageCount, previewPage, previewUrl }) =>
          Message.PreviewLoaded({ pageCount, previewPage, previewUrl }),
      }),
    ),
)

const SignPdf = Command.make(
  "PdfSignExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        signature: Schema.String,
        page: Schema.Finite,
        position: Schema.String,
        size: Schema.Finite,
        style: Schema.String,
        line: Schema.Boolean,
        includeDate: Schema.Boolean,
        color: Schema.String,
        outputName: Schema.String,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => signPdfFile(file, values),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be signed.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.SignFailed({ message: failure.message }),
        onSuccess: (result) => Message.Signed({ result }),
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

const isPosition = (value: string): boolean => POSITIONS.some(([position]) => position === value)
const isStyle = (value: string): boolean => STYLES.some((style) => style === value)

const resolvedPage = (model: Model): number => {
  if (model.pageCount < 1) return 0
  const requested = Math.trunc(model.page)
  const page = requested < 0 ? model.pageCount + requested + 1 : requested
  return page >= 1 && page <= model.pageCount ? page : 0
}

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.pageCount < 1
  return [
    {
      id: "export",
      label: model.exporting ? "Signing…" : "Export",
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
  if (model.loading) return { text: "Reading PDF", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Signing PDF", tone: "busy" }
  if (model.pageCount < 1) return { text: "Add a PDF to sign", tone: "idle" }
  const page = resolvedPage(model)
  return {
    text: `${model.pageCount} page${model.pageCount === 1 ? "" : "s"} · ${page >= 1 ? `sign page ${page}` : `page ${model.page} is outside`}`,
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
  name: "PdfSign",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const pageValue = initialNumber($.props.values, "page", 2)
    const position = initialString($.props.values, "position", "bottom-right")
    const style = initialString($.props.values, "style", "italic")
    const model: Model = {
      signature: initialString($.props.values, "signature", "Ada Lovelace"),
      page: pageValue,
      position: isPosition(position) ? position : "bottom-right",
      size: initialNumber($.props.values, "size", 28),
      style: isStyle(style) ? style : "italic",
      line: initialBoolean($.props.values, "line", true),
      includeDate: initialBoolean($.props.values, "includeDate", false),
      color: initialString($.props.values, "color", "#1F3A68"),
      outputName: initialString($.props.values, "outputName", "signed.pdf"),
      pageCount: 0,
      previewPage: 0,
      previewUrl: null,
      loading: file !== undefined,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model).emit(
          Events.ActionsChanged({ actions: [...actionsFor(model)] }),
          Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
        )
      : $.set(model).run(LoadPreview.make({ file, page: model.page }))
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
      case "PreviewLoaded": {
        const next = {
          ...$.model,
          pageCount: message.pageCount,
          previewPage: message.previewPage,
          previewUrl: message.previewUrl,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "PreviewFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "SignatureChanged":
        return $.set({ ...$.model, signature: message.value })
      case "PageChanged": {
        if (!Number.isFinite(message.value)) return $.model
        const page = Math.trunc(message.value)
        const next = { ...$.model, page }
        const file = $.props.staged[0]?.file
        return file === undefined
          ? withState($.set(next), next, statusFor(next).text, "idle")
          : withState(
              $.set(next).run(LoadPreview.make({ file, page })),
              next,
              statusFor(next).text,
              "idle",
            )
      }
      case "PositionChanged":
        return isPosition(message.value) ? $.set({ ...$.model, position: message.value }) : $.model
      case "SizeChanged":
        return Number.isFinite(message.value)
          ? $.set({ ...$.model, size: Math.min(72, Math.max(8, message.value)) })
          : $.model
      case "StyleChanged":
        return isStyle(message.value) ? $.set({ ...$.model, style: message.value }) : $.model
      case "LineChanged":
        return $.set({ ...$.model, line: message.value })
      case "DateChanged":
        return $.set({ ...$.model, includeDate: message.value })
      case "ColorChanged":
        return $.set({ ...$.model, color: message.value })
      case "OutputNameChanged":
        return $.set({ ...$.model, outputName: message.value })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        if (base.signature.trim().length === 0) {
          const next = { ...base, error: "Type a signature first." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.pageCount < 1 || resolvedPage(base) < 1) {
          const next = {
            ...base,
            error: `Page ${base.page} is outside this ${base.pageCount}-page PDF.`,
          }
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
            SignPdf.make({
              file,
              values: {
                signature: exporting.signature,
                page: exporting.page,
                position: exporting.position,
                size: exporting.size,
                style: exporting.style,
                line: exporting.line,
                includeDate: exporting.includeDate,
                color: exporting.color,
                outputName: exporting.outputName,
              },
            }),
          ),
          exporting,
          "Signing PDF",
          "busy",
        )
      }
      case "Signed": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "signed.pdf"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({
            text: `Signed page ${resolvedPage(next)} to ${name}`,
            tone: "done",
          }),
        )
      }
      case "SignFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const disabled = model.loading || model.exporting
    const page = resolvedPage(model)
    const overlay = overlayStyle(model)

    const signatureInput = h.label
      .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Signature"),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "text")
          .attr("placeholder", "Type your name")
          .attr("data-testid", "workspace-signature")
          .value(model.signature)
          .on("input", ({ value }) => Message.SignatureChanged({ value })),
      )

    const pageInput = h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
      h.span.children("Page"),
      h.input
        .class(
          "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
        )
        .attr("type", "number")
        .attr("min", "-999")
        .attr("max", "999")
        .attr("step", "1")
        .attr("data-testid", "workspace-page")
        .value(String(model.page))
        .on("input", ({ value }) => {
          const parsed = Number(value)
          return Number.isFinite(parsed) ? Message.PageChanged({ value: parsed }) : undefined
        }),
    )

    const positionButtons = POSITIONS.map(([value, label]) => {
      const selected = model.position === value
      return h.button
        .key(value)
        .class(
          "h-8 rounded-[var(--radius-field)] border px-1 text-[11px] font-medium",
          selected
            ? "border-accent bg-accent-soft text-ink"
            : "border-hairline bg-card text-ink-3 hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", selected ? "true" : "false")
        .attr("data-testid", `workspace-position-${value}`)
        .attr("disabled", disabled ? "" : undefined)
        .on("click", Message.PositionChanged({ value }))
        .children(label)
    })

    const styleButton = (value: "italic" | "print", label: string) => {
      const selected = model.style === value
      return h.button
        .key(value)
        .class(
          "h-8 rounded-[var(--radius-field)] border px-3 text-xs font-medium",
          selected
            ? "border-accent bg-accent-soft text-ink"
            : "border-hairline bg-card text-ink-3 hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", selected ? "true" : "false")
        .attr("data-testid", `workspace-style-${value}`)
        .attr("disabled", disabled ? "" : undefined)
        .on("click", Message.StyleChanged({ value }))
        .children(label)
    }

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

    const preview =
      model.previewUrl === null
        ? h.div
            .class(
              "grid min-h-[280px] place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children(model.loading ? "Reading the PDF page…" : "The page preview is unavailable.")
        : h.div
            .class(
              "relative mx-auto max-h-[560px] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-white shadow-card",
            )
            .attr("data-testid", "workspace-page-preview")
            .children(
              h.img
                .class("block h-auto w-full")
                .attr("src", model.previewUrl)
                .attr("alt", `Preview of page ${model.previewPage}`),
              h.div
                .class("pointer-events-none absolute flex flex-col items-stretch")
                .style(overlay)
                .children(
                  h.span
                    .class("whitespace-nowrap")
                    .style({
                      color: model.color,
                      fontStyle: model.style === "italic" ? "italic" : "normal",
                      fontFamily:
                        model.style === "italic" ? "Georgia, serif" : '"Public Sans", sans-serif',
                      fontSize: "clamp(12px, 2.2vw, 26px)",
                      fontWeight: model.style === "italic" ? "400" : "600",
                    })
                    .children(model.signature.trim().length > 0 ? model.signature : "Signature"),
                  model.line
                    ? h.span.class("mt-1 block h-px").style({ background: model.color })
                    : null,
                ),
            )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-sign")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(file?.name ?? "Sign PDF"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                model.pageCount > 0
                  ? `${model.pageCount} page${model.pageCount === 1 ? "" : "s"} · signing page ${page >= 1 ? page : "—"} at ${model.position.replace("-", " ")}`
                  : "Type a signature, then choose the page and corner",
              ),
          ),
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]").children(
          preview,
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              signatureInput,
              h.div.class("grid grid-cols-2 gap-3").children(
                pageInput,
                h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                  h.span.children("Size"),
                  h.input
                    .class(
                      "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                    )
                    .attr("type", "number")
                    .attr("min", "8")
                    .attr("max", "72")
                    .attr("step", "1")
                    .attr("data-testid", "workspace-size")
                    .value(String(model.size))
                    .on("input", ({ value }) => {
                      const parsed = Number(value)
                      return Number.isFinite(parsed)
                        ? Message.SizeChanged({ value: parsed })
                        : undefined
                    }),
                ),
              ),
              h.div.class("flex flex-col gap-2").children(
                h.span.class("text-xs font-medium text-ink-3").children("Position"),
                h.div
                  .class("grid grid-cols-3 gap-1.5")
                  .attr("role", "group")
                  .attr("aria-label", "Signature position")
                  .children(...positionButtons),
              ),
              h.div
                .class("flex flex-col gap-2")
                .children(
                  h.span.class("text-xs font-medium text-ink-3").children("Style"),
                  h.div
                    .class("flex gap-1.5")
                    .children(styleButton("italic", "Italic"), styleButton("print", "Print")),
                ),
              h.div.class("flex flex-wrap gap-4").children(
                h.label.class("flex items-center gap-2 text-xs font-medium text-ink-3").children(
                  h.input
                    .attr("type", "checkbox")
                    .attr("data-testid", "workspace-line")
                    .checked(model.line)
                    .on("change", ({ checked }) => Message.LineChanged({ value: checked })),
                  h.span.children("Signature line"),
                ),
                h.label.class("flex items-center gap-2 text-xs font-medium text-ink-3").children(
                  h.input
                    .attr("type", "checkbox")
                    .attr("data-testid", "workspace-include-date")
                    .checked(model.includeDate)
                    .on("change", ({ checked }) => Message.DateChanged({ value: checked })),
                  h.span.children("Add today's date"),
                ),
              ),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Ink color"),
                h.input
                  .class("h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card")
                  .attr("type", "color")
                  .attr("data-testid", "workspace-color")
                  .value(model.color)
                  .on("input", ({ value }) => Message.ColorChanged({ value })),
              ),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Output name"),
                h.input
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("type", "text")
                  .attr("data-testid", "workspace-output-name")
                  .value(model.outputName)
                  .on("input", ({ value }) => Message.OutputNameChanged({ value })),
              ),
            ),
        ),
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            "This is a visual signature, not a cryptographic certificate. The PDF stays in this tab; Export writes a new file.",
          ),
      )
  },
})

function overlayStyle(model: Model): Record<string, string> {
  const vertical = model.position.startsWith("top")
    ? { top: "6%" }
    : model.position === "center"
      ? { top: "50%" }
      : { bottom: "6%" }
  const horizontal = model.position.endsWith("left")
    ? { left: "6%" }
    : model.position.endsWith("right")
      ? { right: "6%" }
      : { left: "50%" }
  const transform = [
    model.position === "center" ? "translateY(-50%)" : "",
    !model.position.endsWith("left") && !model.position.endsWith("right") ? "translateX(-50%)" : "",
  ]
    .filter((part) => part.length > 0)
    .join(" ")
  return transform.length === 0
    ? { ...vertical, ...horizontal }
    : { ...vertical, ...horizontal, transform }
}
