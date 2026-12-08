import { Command, Component, Mount, UiSchema } from "effect/ui"
import { Effect, Schema } from "effect"
import { Field, Input } from "effect/ui/kit"
import { Html } from "effect/ui/html"
import type { TextField } from "@liteutils/toolkit"
import { issueAt, rawValue } from "./model.ts"
import {
  controlId,
  errorClass,
  fieldAttrs,
  fieldShell,
  hintClass,
  inputClass,
  labelClass,
  textareaClass,
} from "./shared.ts"
import type { FieldRenderOptions } from "./types.ts"

type TextOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: TextField }

const FileSchema = Schema.declare(
  (value): value is File => typeof File === "function" && value instanceof File,
  { expected: "File" },
)

const primaryMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  Dropped: { file: FileSchema },
  Read: { text: Schema.String },
})
const primaryEvents = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })

/** Read a dropped text file; the File stays out of the component Model. */
class ReadTextFile extends Command.Service<ReadTextFile>()("@liteutils/web/ReadTextFile", {
  args: { file: FileSchema },
  success: Schema.Struct({ text: Schema.String }),
}) {
  static readonly layer = ReadTextFile.toLayer(
    Effect.succeed(({ file }: { readonly file: File }) =>
      Effect.promise(() => file.text()).pipe(
        Effect.map((text) => ({ text })),
        Effect.orElseSucceed(() => ({ text: "" })),
      ),
    ),
  )
}

/**
 * Hydration removes the text content the server wrote as a textarea's value.
 * Assigning the value again marks the control dirty so it keeps it, and only
 * when the browser lost it, so text typed before hydration is left alone.
 */
const RestoreTextareaValue = Mount.make(
  "RestoreTextareaValue",
  { args: { value: Schema.String } },
  (node: HTMLTextAreaElement, args) =>
    Effect.sync(() => {
      if (node.value.length === 0 && args.value.length > 0) node.value = args.value
      return Component.noop
    }),
)

const isTextFile = (file: File, acceptFiles: ReadonlyArray<string> | undefined): boolean => {
  const name = file.name.toLowerCase()
  if (acceptFiles !== undefined && acceptFiles.length > 0) {
    if (acceptFiles.some((extension) => name.endsWith(extension.toLowerCase()))) return true
  }
  return file.type.startsWith("text/") || /\.(?:txt|md|markdown|csv|tsv|json|log)$/u.test(name)
}

const PrimaryTextControlView = Html.component({
  name: "FieldPrimaryText",
  props: Schema.Struct({
    path: Schema.String,
    label: Schema.String,
    hint: Schema.optional(Schema.String),
    error: Schema.optional(Schema.String),
    value: Schema.String,
    placeholder: Schema.optional(Schema.String),
    mono: Schema.optional(Schema.Boolean),
    maxLength: Schema.optional(Schema.Finite),
    acceptFiles: Schema.optional(Schema.Array(Schema.String)),
    disabled: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({ notice: Schema.NullOr(Schema.String) }),
  message: primaryMessage,
  events: primaryEvents,
}).make({
  init: () => ({ notice: null }),
  update: {
    Typed: ($, { value }) => $.set({ notice: null }).emit(primaryEvents.Changed({ value })),
    Dropped: ($, { file }) => {
      if (!isTextFile(file, $.props.acceptFiles)) {
        const accepted =
          $.props.acceptFiles === undefined || $.props.acceptFiles.length === 0
            ? "a text file"
            : $.props.acceptFiles.join(", ")
        return $.evolve({ notice: `This pane accepts ${accepted}.` })
      }
      return $.set({ notice: null }).run(
        ReadTextFile.make({ file }).pipe(Command.map(({ text }) => primaryMessage.Read({ text }))),
      )
    },
    Read: ($, { text }) =>
      text.length === 0
        ? $.evolve({ notice: "That file was empty or could not be read as text." })
        : $.set({ notice: null }).emit(primaryEvents.Changed({ value: text })),
  },
  view: (h, model) =>
    Field(h, {
      key: h.props.path,
      props: {
        id: controlId(h.props.path),
        described: h.props.hint !== undefined,
        invalid: h.props.error !== undefined,
      },
      view: (field) =>
        field.root(h.div.class(fieldShell).attrs(fieldAttrs("text", h.props.path))).children(
          field.label(h.label.class(labelClass)).children(h.props.label),
          field
            .control(h.textarea)
            .class(
              `${textareaClass} field-sizing-content ${
                h.props.mono === true ? "font-mono" : ""
              } min-h-[45vh] text-[13px]`,
            )
            .attrs({
              name: h.props.path,
              placeholder: h.props.placeholder,
              maxlength: h.props.maxLength === undefined ? undefined : String(h.props.maxLength),
            })
            .value(h.props.value)
            .onMount(RestoreTextareaValue({ value: h.props.value }))
            .on("input", ({ value }) => primaryMessage.Typed({ value }))
            .on("dragover", () => undefined, { preventDefault: true })
            .on(
              "drop",
              ({ files }) =>
                files[0] === undefined ? undefined : primaryMessage.Dropped({ file: files[0] }),
              { preventDefault: true },
            ),
          h.p
            .class("m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4")
            .children(
              h.props.acceptFiles === undefined || h.props.acceptFiles.length === 0
                ? "Drop a text file here"
                : `Drop ${h.props.acceptFiles.join(", ")} here`,
            ),
          model.notice === null
            ? null
            : h.p
                .class(
                  "m-0 rounded-[var(--radius-field)] border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-ink-2",
                )
                .attr("role", "alert")
                .children(model.notice),
          h.props.hint === undefined
            ? null
            : field.description(h.p.class(hintClass)).children(h.props.hint),
          h.props.error === undefined
            ? null
            : field.error(h.div.class(errorClass))?.children(h.props.error),
        ),
    }),
})

const PrimaryTextControl = Component.provide(PrimaryTextControlView, ReadTextFile.layer)

/** A single-line, multiline or primary text input. */
export const TextControl = <Msg>(h: Html.H<Msg>, options: TextOptions<Msg>) => {
  const value = String(rawValue(options.spec, options.value))
  const issue = issueAt(options.issues, options.path)
  const described = options.spec.hint !== undefined
  const multiline =
    options.spec.secret !== true &&
    (options.spec.multiline === true || options.spec.primary === true)

  if (options.spec.primary === true) {
    return PrimaryTextControl(h, {
      key: options.path,
      props: {
        path: options.path,
        label: options.spec.label,
        ...(options.spec.hint === undefined ? {} : { hint: options.spec.hint }),
        ...(issue === undefined ? {} : { error: issue.message }),
        value,
        ...(options.spec.placeholder === undefined
          ? {}
          : { placeholder: options.spec.placeholder }),
        ...(options.spec.mono === undefined ? {} : { mono: options.spec.mono }),
        ...(options.spec.maxLength === undefined ? {} : { maxLength: options.spec.maxLength }),
        ...(options.spec.acceptFiles === undefined
          ? {}
          : { acceptFiles: [...options.spec.acceptFiles] }),
        ...(options.disabled === undefined ? {} : { disabled: options.disabled }),
      },
      onEmit: {
        Changed: ({ value: next }) => options.onChange(next),
      },
    })
  }

  return Field(h, {
    key: options.path,
    props: { id: controlId(options.path), described, invalid: issue !== undefined },
    view: (field) => {
      const hint =
        options.spec.hint === undefined
          ? null
          : field.description(h.p.class(hintClass)).children(options.spec.hint)
      const error =
        issue === undefined ? null : field.error(h.div.class(errorClass))?.children(issue.message)

      if (!multiline) {
        return field.root(h.div.class(fieldShell).attrs(fieldAttrs("text", options.path))).children(
          field.label(h.label.class(labelClass)).children(options.spec.label),
          Input(h, {
            element: field.control(h.input),
            props: { value, disabled: field.disabled },
            onUpdate: ({ value: next }) => options.onChange(next),
          })
            .class(`${inputClass} ${options.spec.mono === true ? "font-mono" : ""}`)
            .attrs({
              name: options.path,
              placeholder: options.spec.placeholder,
              maxlength:
                options.spec.maxLength === undefined ? undefined : String(options.spec.maxLength),
              ...(options.spec.secret === true
                ? {
                    type: "password",
                    autocomplete: "new-password",
                    spellcheck: "false",
                    autocapitalize: "off",
                  }
                : {}),
            }),
          hint,
          error,
        )
      }

      return field.root(h.div.class(fieldShell).attrs(fieldAttrs("text", options.path))).children(
        field.label(h.label.class(labelClass)).children(options.spec.label),
        field
          .control(h.textarea)
          .class(
            `${textareaClass} field-sizing-content ${
              options.spec.mono === true ? "font-mono" : ""
            } min-h-32`,
          )
          .attrs({
            name: options.path,
            placeholder: options.spec.placeholder,
            maxlength:
              options.spec.maxLength === undefined ? undefined : String(options.spec.maxLength),
          })
          .value(value)
          .onMount(RestoreTextareaValue({ value }))
          .on("input", ({ value: next }) => options.onChange(next)),
        hint,
        error,
      )
    },
  })
}
