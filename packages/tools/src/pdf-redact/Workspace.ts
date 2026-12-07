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
import { analyzeRedaction, redactPdfFile } from "./redact.ts"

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
  search: Schema.String,
  matchCase: Schema.Boolean,
  wholeWord: Schema.Boolean,
  pages: Schema.String,
  dpi: Schema.Finite,
  padding: Schema.Finite,
  outputName: Schema.String,
  pageCount: Schema.Finite,
  matchCount: Schema.Finite,
  matchedPages: Schema.Array(Schema.Finite),
  previewPage: Schema.Finite,
  previewUrl: Schema.NullOr(Schema.String),
  dirty: Schema.Boolean,
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Analyzed: { result: Schema.Unknown },
  AnalyzeFailed: { message: Schema.String },
  SearchChanged: { value: Schema.String },
  MatchCaseChanged: { value: Schema.Boolean },
  WholeWordChanged: { value: Schema.Boolean },
  PagesChanged: { value: Schema.String },
  DpiChanged: { value: Schema.Finite },
  PaddingChanged: { value: Schema.Finite },
  OutputNameChanged: { value: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Redacted: { result: Schema.Unknown },
  RedactFailed: { message: Schema.String },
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

const Analyze = Command.make(
  "PdfRedactAnalyze",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        search: Schema.String,
        matchCase: Schema.Boolean,
        wholeWord: Schema.Boolean,
        pages: Schema.String,
        padding: Schema.Finite,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => analyzeRedaction(file, values),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be searched.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.AnalyzeFailed({ message: failure.message }),
        onSuccess: (result) => Message.Analyzed({ result }),
      }),
    ),
)

const RedactPdf = Command.make(
  "PdfRedactExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        search: Schema.String,
        matchCase: Schema.Boolean,
        wholeWord: Schema.Boolean,
        pages: Schema.String,
        dpi: Schema.Finite,
        padding: Schema.Finite,
        outputName: Schema.String,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => redactPdfFile(file, values),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The PDF could not be redacted.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.RedactFailed({ message: failure.message }),
        onSuccess: (result) => Message.Redacted({ result }),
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

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.pageCount < 1
  const busy = model.loading || model.exporting
  return [
    {
      id: "scan",
      label: "Find matches",
      ...(unavailable
        ? { disabledReason: "Add a PDF first" }
        : busy
          ? { disabledReason: "The PDF is busy" }
          : {}),
    },
    {
      id: "export",
      label: model.exporting ? "Redacting…" : "Export",
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add a PDF first" }
        : busy
          ? { disabledReason: "The PDF is busy" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading PDF", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Redacting PDF", tone: "busy" }
  if (model.pageCount < 1) return { text: "Add a PDF to redact", tone: "idle" }
  if (model.dirty) return { text: "Find matches to refresh the preview", tone: "idle" }
  if (model.matchCount === 0) return { text: "No matches on the selected pages", tone: "idle" }
  return {
    text: `${model.matchCount} match${model.matchCount === 1 ? "" : "es"} on page${model.matchedPages.length === 1 ? "" : "s"} ${model.matchedPages.join(", ")}`,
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

const analysisValues = (model: Model) => ({
  search: model.search,
  matchCase: model.matchCase,
  wholeWord: model.wholeWord,
  pages: model.pages,
  padding: model.padding,
})

export default Html.component({
  name: "PdfRedact",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const model: Model = {
      search: initialString($.props.values, "search", "Account number"),
      matchCase: initialBoolean($.props.values, "matchCase", false),
      wholeWord: initialBoolean($.props.values, "wholeWord", false),
      pages: initialString($.props.values, "pages", "all"),
      dpi: initialNumber($.props.values, "dpi", 150),
      padding: initialNumber($.props.values, "padding", 2),
      outputName: initialString($.props.values, "outputName", "redacted.pdf"),
      pageCount: 0,
      matchCount: 0,
      matchedPages: [],
      previewPage: 0,
      previewUrl: null,
      dirty: false,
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
      : $.set(model).run(Analyze.make({ file, values: analysisValues(model) }))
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
      case "Analyzed": {
        const analysis = message.result as {
          readonly pageCount: number
          readonly matchCount: number
          readonly matchedPages: ReadonlyArray<number>
          readonly previewPage: number
          readonly previewUrl: string | null
        }
        const next: Model = {
          ...$.model,
          pageCount: analysis.pageCount,
          matchCount: analysis.matchCount,
          matchedPages: [...analysis.matchedPages],
          previewPage: analysis.previewPage,
          previewUrl: analysis.previewUrl,
          dirty: false,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
      }
      case "AnalyzeFailed": {
        const next = { ...$.model, loading: false, dirty: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "SearchChanged":
        return $.set({ ...$.model, search: message.value, dirty: true })
      case "MatchCaseChanged":
        return $.set({ ...$.model, matchCase: message.value, dirty: true })
      case "WholeWordChanged":
        return $.set({ ...$.model, wholeWord: message.value, dirty: true })
      case "PagesChanged":
        return $.set({ ...$.model, pages: message.value, dirty: true })
      case "DpiChanged":
        return Number.isFinite(message.value)
          ? $.set({ ...$.model, dpi: Math.min(400, Math.max(72, message.value)) })
          : $.model
      case "PaddingChanged":
        return Number.isFinite(message.value)
          ? $.set({ ...$.model, padding: Math.min(24, Math.max(0, message.value)) })
          : $.model
      case "OutputNameChanged":
        return $.set({ ...$.model, outputName: message.value })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "scan" && message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged PDF is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.search.trim().length === 0) {
          const next = { ...base, error: "Type the text to redact." }
          return withState($.set(next), next, next.error, "error")
        }
        if (message.action === "scan") {
          const loading = { ...base, loading: true, error: null }
          return withState(
            $.set(loading).run(Analyze.make({ file, values: analysisValues(loading) })),
            loading,
            "Searching pages",
            "busy",
          )
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            RedactPdf.make({
              file,
              values: {
                search: exporting.search,
                matchCase: exporting.matchCase,
                wholeWord: exporting.wholeWord,
                pages: exporting.pages,
                dpi: exporting.dpi,
                padding: exporting.padding,
                outputName: exporting.outputName,
              },
            }),
          ),
          exporting,
          "Redacting PDF",
          "busy",
        )
      }
      case "Redacted": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "redacted.pdf"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: `Redacted to ${name}`, tone: "done" }),
        )
      }
      case "RedactFailed": {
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

    const textField = (
      label: string,
      value: string,
      testId: string,
      handler: (value: string) => Message,
      extra: { readonly type?: string; readonly placeholder?: string } = {},
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", extra.type ?? "text")
          .attr("placeholder", extra.placeholder)
          .attr("data-testid", testId)
          .value(value)
          .on("input", ({ value: raw }) => handler(raw)),
      )

    const numberField = (
      label: string,
      value: number,
      testId: string,
      min: number,
      max: number,
      step: string,
      handler: (value: number) => Message,
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", String(min))
          .attr("max", String(max))
          .attr("step", step)
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed) ? handler(parsed) : undefined
          }),
      )

    const checkField = (
      label: string,
      checked: boolean,
      testId: string,
      handler: (value: boolean) => Message,
    ) =>
      h.label.class("flex items-center gap-2 text-xs font-medium text-ink-3").children(
        h.input
          .attr("type", "checkbox")
          .attr("data-testid", testId)
          .checked(checked)
          .on("change", ({ checked: next }) => handler(next)),
        h.span.children(label),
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

    const preview =
      model.previewUrl === null
        ? h.div
            .class(
              "grid min-h-[280px] place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .attr("data-testid", "workspace-redact-preview")
            .children(
              model.loading
                ? "Searching the PDF…"
                : model.matchCount > 0
                  ? "The match preview could not be rendered."
                  : "Matches appear here after Find matches.",
            )
        : h.div
            .class(
              "relative mx-auto max-h-[560px] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-white shadow-card",
            )
            .attr("data-testid", "workspace-redact-preview")
            .children(
              h.img
                .class("block h-auto w-full")
                .attr("src", model.previewUrl)
                .attr("alt", `Preview of page ${model.previewPage} with redaction boxes`),
            )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-pdf-redact")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(file?.name ?? "Redact PDF"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                model.pageCount > 0
                  ? `${model.pageCount} page${model.pageCount === 1 ? "" : "s"} · ${model.matchCount > 0 ? `${model.matchCount} match${model.matchCount === 1 ? "" : "es"}` : "no matches yet"}`
                  : "Type the text to remove, then find the matches",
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
              textField("Text to remove", model.search, "workspace-search", (value) =>
                Message.SearchChanged({ value }),
              ),
              h.div.class("flex flex-wrap gap-4").children(
                checkField("Match case", model.matchCase, "workspace-match-case", (value) =>
                  Message.MatchCaseChanged({ value }),
                ),
                checkField("Whole words only", model.wholeWord, "workspace-whole-word", (value) =>
                  Message.WholeWordChanged({ value }),
                ),
              ),
              textField(
                "Pages",
                model.pages,
                "workspace-pages",
                (value) => Message.PagesChanged({ value }),
                { placeholder: "all, 1-3, 5, or odd" },
              ),
              h.div.class("grid grid-cols-2 gap-3").children(
                numberField(
                  "Render resolution",
                  model.dpi,
                  "workspace-dpi",
                  72,
                  400,
                  "1",
                  (value) => Message.DpiChanged({ value }),
                ),
                numberField(
                  "Box padding",
                  model.padding,
                  "workspace-padding",
                  0,
                  24,
                  "0.5",
                  (value) => Message.PaddingChanged({ value }),
                ),
              ),
              textField("Output name", model.outputName, "workspace-output-name", (value) =>
                Message.OutputNameChanged({ value }),
              ),
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children(
                  disabled
                    ? "The PDF is being searched or flattened in this tab."
                    : "Matched pages are flattened after the boxes are burned in, so the removed words are no longer selectable text.",
                ),
            ),
        ),
      )
  },
})
