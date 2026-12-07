import { DateTime } from "effect"
import { Field, DateField, TimeField, TimeOfDay } from "effect/ui/kit"
import type { Html } from "effect/ui/html"
import type { DateField as DateFieldSpec } from "@liteutils/toolkit"
import { dateParts, dateTimeValue, isCalendarDate, isIsoTime, issueAt, rawValue } from "./model.ts"
import {
  errorClass,
  controlId,
  fieldAttrs,
  fieldShell,
  hintClass,
  inputClass,
  labelClass,
} from "./shared.ts"
import type { FieldRenderOptions } from "./types.ts"

type DateOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: DateFieldSpec }

const dateTimeOf = (date: string): DateTime.Utc | null =>
  isCalendarDate(date) ? DateTime.makeUnsafe(`${date}T00:00:00Z`) : null

const timeOfDayOf = (time: string): TimeOfDay | null =>
  isIsoTime(time) ? TimeOfDay.make(time) : null

/**
 * A date (and, with `withTime`, a wall-clock time) on the kit's locale-aware
 * date and time fields. Commits are immediate so the raw model stays a string.
 */
export const DateControl = <Msg>(h: Html.H<Msg>, options: DateOptions<Msg>) => {
  const raw = String(rawValue(options.spec, options.value))
  const parts = dateParts(raw)
  const issue = issueAt(options.issues, options.path)
  const described = options.spec.hint !== undefined

  if (options.spec.withTime !== true) {
    return Field(h, {
      key: options.path,
      props: { id: controlId(options.path), described, invalid: issue !== undefined },
      view: (field) =>
        field.root(h.div.class(fieldShell).attrs(fieldAttrs("date", options.path))).children(
          field.label(h.label.class(labelClass)).children(options.spec.label),
          DateField(h, {
            props: {
              value: dateTimeOf(parts.date),
              name: options.path,
              disabled: field.disabled,
            },
            onEmit: {
              Committed: ({ date }) =>
                options.onChange(date === null ? "" : DateTime.formatIsoDateUtc(date)),
            },
            view: (dateField) =>
              dateField.input(
                field.control(h.input.class(inputClass)).attrs({
                  "aria-label": options.spec.label,
                  placeholder: dateField.pattern,
                }),
              ),
          }),
          options.spec.hint === undefined
            ? null
            : field.description(h.p.class(hintClass)).children(options.spec.hint),
          issue === undefined
            ? null
            : field.error(h.div.class(errorClass))?.children(issue.message),
        ),
    })
  }

  return Field(h, {
    key: options.path,
    props: { id: controlId(options.path), described, invalid: issue !== undefined },
    view: (field) =>
      field.root(h.div.class(fieldShell).attrs(fieldAttrs("date", options.path))).children(
        field.legend(h.legend.class(labelClass)).children(options.spec.label),
        field.group(h.div.class("grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]")).children(
          DateField(h, {
            props: {
              value: dateTimeOf(parts.date),
              name: options.path,
              disabled: field.disabled,
            },
            onEmit: {
              Committed: ({ date }) =>
                options.onChange(
                  date === null
                    ? ""
                    : dateTimeValue({
                        date: DateTime.formatIsoDateUtc(date),
                        time: parts.time,
                      }),
                ),
            },
            view: (dateField) =>
              dateField.input(
                field.member(h.input.class(inputClass)).attrs({
                  "aria-label": `${options.spec.label} date`,
                  placeholder: dateField.pattern,
                }),
              ),
          }),
          TimeField(h, {
            props: {
              value: timeOfDayOf(parts.time),
              name: `${options.path}-time`,
              disabled: field.disabled,
            },
            onEmit: {
              Committed: ({ time }) =>
                options.onChange(
                  dateTimeValue({
                    date: parts.date,
                    time: time ?? "00:00",
                  }),
                ),
            },
            view: (timeField) =>
              timeField.input(
                field.member(h.input.class(inputClass)).attrs({
                  "aria-label": `${options.spec.label} time`,
                  placeholder: timeField.pattern,
                }),
              ),
          }),
        ),
        options.spec.hint === undefined
          ? null
          : field.description(h.p.class(hintClass)).children(options.spec.hint),
        issue === undefined ? null : field.error(h.div.class(errorClass))?.children(issue.message),
      ),
  })
}
