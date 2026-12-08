import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { decodeImage } from "../_shared/image.ts"

const MIN_ZOOM = 25
const MAX_ZOOM = 400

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
  index: Schema.Finite,
  zoom: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite,
  urls: Schema.Record(Schema.String, Schema.String),
  loading: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ImageLoaded: { width: Schema.Finite, height: Schema.Finite },
  LoadFailed: { message: Schema.String },
  IndexSelected: { index: Schema.Finite },
  ZoomChanged: { value: Schema.Finite },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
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
})

const MeasureImage = Command.make(
  "ImageViewerMeasure",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    Effect.tryPromise({
      try: async () => {
        const decoded = await decodeImage(file)
        try {
          return { width: decoded.width, height: decoded.height }
        } finally {
          decoded.close()
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The image could not be read.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ width, height }) => Message.ImageLoaded({ width, height }),
      }),
    ),
)

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const actionsFor = (
  model: Model,
  total: number,
  startZoom: number,
): ReadonlyArray<WorkspaceAction> => [
  {
    id: "previous",
    label: "Previous",
    ...(model.index <= 0 ? { disabledReason: "This is the first image" } : {}),
  },
  {
    id: "next",
    label: "Next",
    ...(model.index >= total - 1 ? { disabledReason: "This is the last image" } : {}),
  },
  {
    id: "zoom-out",
    label: "Zoom out",
    ...(model.zoom <= MIN_ZOOM ? { disabledReason: "Already at the minimum zoom" } : {}),
  },
  {
    id: "zoom-in",
    label: "Zoom in",
    ...(model.zoom >= MAX_ZOOM ? { disabledReason: "Already at the maximum zoom" } : {}),
  },
  {
    id: "reset",
    label: "Reset zoom",
    ...(model.zoom === startZoom ? { disabledReason: "The starting zoom is already active" } : {}),
  },
]

const currentFile = (props: Props, index: number) => props.staged[index]

const statusFor = (model: Model, props: Props): { text: string; tone: WorkspaceStatusTone } => {
  const file = currentFile(props, model.index)
  if (file === undefined) return { text: "Add an image to view", tone: "idle" }
  if (model.loading) return { text: `Reading ${file.name}`, tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  const size = model.width > 0 ? `${model.width} × ${model.height}` : "Reading dimensions"
  return {
    text: `${file.name} · ${model.index + 1} of ${props.staged.length} · ${size} · ${model.zoom}%`,
    tone: "idle",
  }
}

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
  props: Props,
) => {
  const status = statusFor(model, props)
  const startZoom = clamp(initialNumber(props.values, "startZoom", 100), MIN_ZOOM, MAX_ZOOM)
  return step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model, props.staged.length, startZoom)] }),
    Events.StatusChanged({ text: status.text, tone: status.tone }),
  )
}

export default Html.component({
  name: "ImageViewer",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const urls: Record<string, string> = {}
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      for (const staged of $.props.staged) urls[staged.id] = URL.createObjectURL(staged.file)
    }
    const model: Model = {
      index: 0,
      zoom: clamp(initialNumber($.props.values, "startZoom", 100), MIN_ZOOM, MAX_ZOOM),
      width: 0,
      height: 0,
      urls,
      loading: $.props.staged.length > 0,
      error: null,
      lastInvoke: 0,
    }
    const file = $.props.staged[0]?.file
    return file === undefined ? $.set(model) : $.set(model).run(MeasureImage.make({ file }))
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
      case "ImageLoaded": {
        const next = { ...$.model, width: message.width, height: message.height, loading: false }
        return withState($.set(next), next, $.props)
      }
      case "LoadFailed": {
        const next = {
          ...$.model,
          width: 0,
          height: 0,
          loading: false,
          error: message.message,
        }
        return withState($.set(next), next, $.props)
      }
      case "IndexSelected": {
        const index = clamp(Math.round(message.index), 0, Math.max(0, $.props.staged.length - 1))
        const file = currentFile($.props, index)?.file
        const next = {
          ...$.model,
          index,
          width: 0,
          height: 0,
          error: null,
          loading: file !== undefined,
        }
        return file === undefined
          ? withState($.set(next), next, $.props)
          : withState($.set(next).run(MeasureImage.make({ file })), next, $.props)
      }
      case "ZoomChanged": {
        const next = { ...$.model, zoom: clamp(Math.round(message.value), MIN_ZOOM, MAX_ZOOM) }
        return withState($.set(next), next, $.props)
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        const total = $.props.staged.length
        if (message.action === "previous") {
          const index = Math.max(0, base.index - 1)
          const file = currentFile($.props, index)?.file
          const next = {
            ...base,
            index,
            width: 0,
            height: 0,
            error: null,
            loading: file !== undefined,
          }
          return file === undefined
            ? withState($.set(next), next, $.props)
            : withState($.set(next).run(MeasureImage.make({ file })), next, $.props)
        }
        if (message.action === "next") {
          const index = Math.min(total - 1, base.index + 1)
          const file = currentFile($.props, index)?.file
          const next = {
            ...base,
            index,
            width: 0,
            height: 0,
            error: null,
            loading: file !== undefined,
          }
          return file === undefined
            ? withState($.set(next), next, $.props)
            : withState($.set(next).run(MeasureImage.make({ file })), next, $.props)
        }
        if (message.action === "zoom-in" || message.action === "zoom-out") {
          const step = message.action === "zoom-in" ? 25 : -25
          const next = { ...base, zoom: clamp(base.zoom + step, MIN_ZOOM, MAX_ZOOM) }
          return withState($.set(next), next, $.props)
        }
        if (message.action === "reset") {
          const next = {
            ...base,
            zoom: clamp(initialNumber($.props.values, "startZoom", 100), MIN_ZOOM, MAX_ZOOM),
          }
          return withState($.set(next), next, $.props)
        }
        return withState($.set(base), base, $.props)
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const files = h.props.staged
    const current = files[model.index]
    const url = current === undefined ? undefined : model.urls[current.id]
    const empty =
      files.length === 0
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children("Drop one or more images to open them in this viewer.")
        : null
    const thumbnails =
      files.length <= 1
        ? null
        : h.div
            .class("flex gap-2 overflow-x-auto pb-1")
            .attr("data-testid", "workspace-image-thumbs")
            .children(
              ...files.map((file, index) =>
                h.button
                  .key(file.id)
                  .class(
                    "h-16 w-24 shrink-0 overflow-hidden rounded-[var(--radius-field)] border-2 bg-surface-2 p-0",
                    index === model.index ? "border-accent" : "border-hairline hover:border-ink-3",
                  )
                  .attr("type", "button")
                  .attr("aria-label", `View ${file.name}`)
                  .attr("aria-pressed", index === model.index ? "true" : "false")
                  .attr("data-testid", `workspace-image-thumb-${index}`)
                  .on("click", Message.IndexSelected({ index }))
                  .children(
                    h.img
                      .class("h-full w-full object-cover")
                      .attr("src", model.urls[file.id] ?? "")
                      .attr("alt", ""),
                  ),
              ),
            )
    const preview =
      current === undefined || url === undefined
        ? null
        : h.div
            .class(
              "flex min-h-[320px] items-center justify-center overflow-auto rounded-[var(--radius-card)] border border-hairline bg-[#211D17] p-3",
            )
            .attr("data-testid", "workspace-image-preview")
            .children(
              h.img
                .class("block h-auto max-w-none")
                .attr("src", url)
                .attr("alt", `Preview of ${current.name}`)
                .attr("data-testid", "workspace-image-preview-img")
                .style({ width: `${model.zoom}%` }),
            )
    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-image-viewer")
      .children(
        h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
          h.div
            .class("flex min-w-0 flex-col gap-0.5")
            .children(
              h.h2
                .class("m-0 truncate text-base font-semibold text-ink")
                .children(current?.name ?? "Image Viewer"),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  current === undefined
                    ? "Choose images to inspect them at any zoom"
                    : `${model.index + 1} of ${files.length} · ${model.width > 0 ? `${model.width} × ${model.height} px · ` : ""}${model.zoom}%`,
                ),
            ),
          h.div.class("flex items-center gap-1.5").children(
            h.button
              .class(
                "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
              )
              .attr("type", "button")
              .attr("data-testid", "workspace-image-prev")
              .attr("disabled", model.index <= 0 ? "" : undefined)
              .on("click", Message.IndexSelected({ index: model.index - 1 }))
              .children("Previous"),
            h.button
              .class(
                "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
              )
              .attr("type", "button")
              .attr("data-testid", "workspace-image-next")
              .attr("disabled", model.index >= files.length - 1 ? "" : undefined)
              .on("click", Message.IndexSelected({ index: model.index + 1 }))
              .children("Next"),
          ),
        ),
        empty,
        preview,
        thumbnails,
        model.error === null
          ? null
          : h.p
              .class(
                "m-0 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
              )
              .attr("role", "alert")
              .attr("data-testid", "workspace-error")
              .children(model.error),
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            "The files stay in this tab. This viewer does not edit or save them; the image tools create a new file when you need one.",
          ),
      )
  },
})
