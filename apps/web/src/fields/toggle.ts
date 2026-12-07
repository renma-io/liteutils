import { Field, Switch } from "effect/ui/kit"
import type { Html } from "effect/ui/html"
import type { ToggleField } from "@liteutils/toolkit"
import { issueAt, rawValue } from "./model.ts"
import { errorClass, controlId, fieldAttrs, fieldShell, hintClass, labelClass } from "./shared.ts"
import type { FieldRenderOptions } from "./types.ts"

type ToggleOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: ToggleField }

/** A switch with its label and help text, built on the kit's labelled button. */
export const ToggleControl = <Msg>(h: Html.H<Msg>, options: ToggleOptions<Msg>) => {
  const checked = rawValue(options.spec, options.value) === true
  const issue = issueAt(options.issues, options.path)
  return Field(h, {
    key: options.path,
    props: {
      id: controlId(options.path),
      described: options.spec.hint !== undefined,
      invalid: issue !== undefined,
    },
    view: (field) =>
      Switch(h, {
        props: { checked, name: options.path, disabled: field.disabled },
        onToggle: ({ checked: next }) => options.onChange(next),
        view: (parts) =>
          field
            .root(h.div.class(fieldShell).attrs(fieldAttrs("toggle", options.path)))
            .children(
              h.div
                .class(
                  "flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2",
                )
                .children(
                  field.label(h.label.class(labelClass)).children(options.spec.label),
                  parts
                    .root(
                      field.control(
                        h.button
                          .class(
                            "relative h-6 w-11 shrink-0 rounded-full border border-hairline-2 transition-colors data-[checked]:border-accent data-[checked]:bg-accent data-[unchecked]:bg-surface-2",
                          )
                          .attr("type", "button"),
                      ),
                    )
                    .children(
                      parts.thumb(
                        h.span.class(
                          "absolute top-0.5 left-0.5 size-[18px] rounded-full bg-white shadow transition-transform data-[checked]:translate-x-5",
                        ),
                      ),
                    ),
                ),
              options.spec.hint === undefined
                ? null
                : field.description(h.p.class(hintClass)).children(options.spec.hint),
              issue === undefined
                ? null
                : field.error(h.div.class(errorClass))?.children(issue.message),
            ),
      }),
  })
}
