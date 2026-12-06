import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { decodeValues } from "@liteutils/toolkit"
import { FieldControl } from "../fields/index.ts"
import {
  FIELD_GALLERY_DEFAULTS,
  FIELD_GALLERY_FIELDS,
  FIELD_ISSUE_EXTRA,
  FIELD_ISSUE_FIELDS,
  FIELD_ISSUE_VALUES,
} from "../dev/fieldsFixture.ts"
import { buttonClassName, PageHeader } from "../ui/index.ts"

const Message = UiSchema.TaggedEnum({
  Changed: { field: Schema.String, value: Schema.Unknown },
  IssueChanged: { field: Schema.String, value: Schema.Unknown },
  Reset: {},
})
type Message = typeof Message.Type

const RawValues = Schema.Record(Schema.String, Schema.Unknown)

const issueList = <Msg>(
  h: Html.H<Msg>,
  issues: ReadonlyArray<{ readonly field: string; readonly message: string }>,
) =>
  issues.length === 0
    ? h.p
        .class("m-0 text-xs font-medium text-ok")
        .attr("data-field-live-issues", "0")
        .children("No issues · the raw values decode cleanly.")
    : h.div
        .class("flex flex-col gap-1")
        .attr("data-field-live-issues", String(issues.length))
        .children(
          h.p
            .class("m-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-warn")
            .children(`${issues.length} ${issues.length === 1 ? "issue" : "issues"}`),
          h.ul
            .class("m-0 flex list-none flex-col gap-1 p-0")
            .children(
              ...issues.map((issue) =>
                h.li
                  .key(`${issue.field}:${issue.message}`)
                  .class("text-xs text-ink-3")
                  .children(
                    h.span.class("font-mono text-ink-2").children(issue.field),
                    " — ",
                    issue.message,
                  ),
              ),
            ),
        )

const card = <Msg>(h: Html.H<Msg>, children: View.Content<Msg>) =>
  h.div
    .class(
      "rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-[var(--shadow-card)]",
    )
    .children(children)

const groupHeading = <Msg>(h: Html.H<Msg>, title: string, count: string) =>
  h.div
    .class("mb-3 flex items-baseline justify-between gap-3")
    .children(
      h.h2.class("m-0 text-lg font-semibold tracking-tight text-ink").children(title),
      h.span.class("font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3").children(count),
    )

/**
 * The development gallery for the new `FieldSpec` controls. `/dev/fields` is
 * only added to the router in a development build; it is not prerendered and
 * never appears in the sitemap.
 */
export const DevFieldsPage = Html.component({
  name: "DevFieldsPage",
  props: Schema.Struct({}),
  model: Schema.Struct({
    values: RawValues,
    issueValues: RawValues,
  }),
  message: Message,
}).make({
  init: () => ({
    values: { ...FIELD_GALLERY_DEFAULTS },
    issueValues: { ...FIELD_ISSUE_VALUES },
  }),
  update: {
    Changed: ($, { field, value }) =>
      $.set({ ...$.model, values: { ...$.model.values, [field]: value } }),
    IssueChanged: ($, { field, value }) =>
      $.set({ ...$.model, issueValues: { ...$.model.issueValues, [field]: value } }),
    Reset: ($) =>
      $.set({
        ...$.model,
        values: { ...FIELD_GALLERY_DEFAULTS },
        issueValues: { ...FIELD_ISSUE_VALUES },
      }),
  },
  view: (h, model) => {
    const decoded = decodeValues(FIELD_GALLERY_FIELDS, model.values)
    const issueDecoded = decodeValues(FIELD_ISSUE_FIELDS, model.issueValues)
    const issues = [...issueDecoded.issues, ...FIELD_ISSUE_EXTRA]

    return h.div
      .class("page dev-fields-page")
      .attr("data-field-gallery", "")
      .children(
        PageHeader(h, {
          eyebrow: "Development",
          title: "Field gallery",
          tagline: "7 field types · 4 choice layouts · inline issues",
          description:
            "Every FieldSpec control, rendered from the raw-value model with the effect/ui kit. This route exists only under vite dev.",
          meta: "This page is excluded from the prerender list and the sitemap.",
          size: "page",
          actions: h.button
            .class(buttonClassName({ variant: "secondary", size: "lg", shape: "compact" }))
            .attr("type", "button")
            .on("click", Message.Reset())
            .children("Reset demo"),
        }),
        h.section
          .class("border-b border-hairline py-5")
          .children(
            h.p
              .class(
                "m-0 mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-3",
              )
              .children("Live decode"),
            issueList(h, decoded.issues),
          ),
        h.section
          .class("py-6")
          .attr("data-field-live", "")
          .children(
            groupHeading(h, "Inputs", "Every FieldSpec type"),
            h.div.class("grid gap-4 md:grid-cols-2 xl:grid-cols-3").children(
              card(
                h,
                FieldControl(h, {
                  name: "quantity",
                  spec: FIELD_GALLERY_FIELDS.quantity,
                  value: model.values["quantity"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "quantity", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "quality",
                  spec: FIELD_GALLERY_FIELDS.quality,
                  value: model.values["quality"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "quality", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "title",
                  spec: FIELD_GALLERY_FIELDS.title,
                  value: model.values["title"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "title", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "notes",
                  spec: FIELD_GALLERY_FIELDS.notes,
                  value: model.values["notes"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "notes", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "mode",
                  spec: FIELD_GALLERY_FIELDS.mode,
                  value: model.values["mode"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "mode", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "format",
                  spec: FIELD_GALLERY_FIELDS.format,
                  value: model.values["format"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "format", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "tone",
                  spec: FIELD_GALLERY_FIELDS.tone,
                  value: model.values["tone"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "tone", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "trim",
                  spec: FIELD_GALLERY_FIELDS.trim,
                  value: model.values["trim"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "trim", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "ink",
                  spec: FIELD_GALLERY_FIELDS.ink,
                  value: model.values["ink"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "ink", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "start",
                  spec: FIELD_GALLERY_FIELDS.start,
                  value: model.values["start"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "start", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "startAt",
                  spec: FIELD_GALLERY_FIELDS.startAt,
                  value: model.values["startAt"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "startAt", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "body",
                  spec: FIELD_GALLERY_FIELDS.body,
                  value: model.values["body"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "body", value }),
                }),
              ),
            ),
            h.div.class("mt-4").children(
              card(
                h,
                FieldControl(h, {
                  name: "rows",
                  spec: FIELD_GALLERY_FIELDS.rows,
                  value: model.values["rows"],
                  issues: decoded.issues,
                  onChange: (value) => Message.Changed({ field: "rows", value }),
                }),
              ),
            ),
          ),
        h.section
          .class("border-t border-hairline py-6")
          .attr("data-field-issue-demo", "")
          .children(
            groupHeading(h, "Issue states", "Invalid values, one control per type"),
            h.p
              .class("m-0 mb-4 max-w-[70ch] text-sm leading-relaxed text-ink-2")
              .children(
                "Each control below starts invalid: a number over its maximum, a title that is too long, an unknown choice, a locked toggle, an invalid color, a date that does not exist, and a row with two bad cells. The message sits under the control, and the last valid result would remain visible in a compute host.",
              ),
            h.div.class("grid gap-4 md:grid-cols-2 xl:grid-cols-3").children(
              card(
                h,
                FieldControl(h, {
                  name: "issueAmount",
                  spec: FIELD_ISSUE_FIELDS.issueAmount,
                  value: model.issueValues["issueAmount"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueAmount", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "issueTitle",
                  spec: FIELD_ISSUE_FIELDS.issueTitle,
                  value: model.issueValues["issueTitle"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueTitle", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "issueMode",
                  spec: FIELD_ISSUE_FIELDS.issueMode,
                  value: model.issueValues["issueMode"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueMode", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "issueActive",
                  spec: FIELD_ISSUE_FIELDS.issueActive,
                  value: model.issueValues["issueActive"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueActive", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "issueInk",
                  spec: FIELD_ISSUE_FIELDS.issueInk,
                  value: model.issueValues["issueInk"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueInk", value }),
                }),
              ),
              card(
                h,
                FieldControl(h, {
                  name: "issueDay",
                  spec: FIELD_ISSUE_FIELDS.issueDay,
                  value: model.issueValues["issueDay"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueDay", value }),
                }),
              ),
            ),
            h.div.class("mt-4").children(
              card(
                h,
                FieldControl(h, {
                  name: "issueLines",
                  spec: FIELD_ISSUE_FIELDS.issueLines,
                  value: model.issueValues["issueLines"],
                  issues,
                  onChange: (value) => Message.IssueChanged({ field: "issueLines", value }),
                }),
              ),
            ),
          ),
        h.section.class("border-t border-hairline py-6").children(
          groupHeading(h, "Raw model", "What the host stores"),
          h.pre
            .class(
              "m-0 max-h-80 overflow-auto rounded-[var(--radius-card)] border border-hairline bg-card-2 p-4 font-mono text-[11px] leading-relaxed text-ink-2",
            )
            .attr("data-field-state", "")
            .children(JSON.stringify(model.values, null, 2)),
        ),
      )
  },
})
