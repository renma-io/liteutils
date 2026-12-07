import { Field, SortableList } from "effect/ui/kit"
import type { Html } from "effect/ui/html"
import type { ListField } from "@liteutils/toolkit"
import {
  addListRow,
  issueAt,
  listRows,
  moveListRow,
  removeListRow,
  rowIds,
  updateListRow,
} from "./model.ts"
import { errorClass, controlId, fieldAttrs, hintClass, labelClass } from "./shared.ts"
import type { FieldRenderer, FieldRenderOptions } from "./types.ts"

type ListOptions<Msg> = FieldRenderOptions<Msg> & {
  readonly spec: ListField
  readonly renderer: FieldRenderer<Msg>
}

const announcementText = (
  itemLabel: string,
  ids: ReadonlyArray<string>,
  announcement:
    | { readonly _tag: string; readonly id: string; readonly position: number }
    | undefined,
): string => {
  if (announcement === undefined) return ""
  const index = ids.indexOf(announcement.id)
  const label = `${itemLabel} ${index + 1}`
  switch (announcement._tag) {
    case "PickedUp":
      return `${label} picked up. Use the arrow keys to move it, Enter to drop it, or Escape to cancel.`
    case "Moved":
      return `${label} will land at position ${announcement.position}.`
    case "Dropped":
      return `${label} dropped at position ${announcement.position}.`
    default:
      return `${label} move cancelled.`
  }
}

/**
 * Repeatable rows: each row renders the item fields inline, with a keyboard
 * sortable handle and Remove; Add sits after the list. Row ids are kept out of
 * the decoded value so focus follows the moved row.
 */
export const ListControl = <Msg>(h: Html.H<Msg>, options: ListOptions<Msg>) => {
  const rows = listRows(options.spec, options.value)
  const ids = rowIds(options.path, rows)
  const issue = issueAt(options.issues, options.path)
  const min = options.spec.min ?? 0
  const max = options.spec.max ?? Number.POSITIVE_INFINITY
  const disabled = options.disabled === true
  const last = rows.length

  return Field(h, {
    key: options.path,
    props: {
      id: controlId(options.path),
      described: options.spec.hint !== undefined,
      invalid: issue !== undefined,
    },
    view: (field) =>
      field
        .root(h.div.class("flex flex-col gap-1.5").attrs(fieldAttrs("list", options.path)))
        .children(
          field.legend(h.legend.class(labelClass)).children(options.spec.label),
          field.group(h.div.class("flex flex-col gap-2")).children(
            SortableList(h, {
              props: { items: ids, disabled: disabled || rows.length < 2 },
              onEmit: {
                Reordered: ({ from, to }) =>
                  options.onChange(moveListRow(options.path, rows, from, to)),
              },
              view: (sortable) =>
                h.div.class("flex flex-col gap-2").children(
                  rows.length === 0
                    ? h.p
                        .class(hintClass)
                        .children(`No ${options.spec.itemLabel.toLowerCase()}s yet.`)
                    : null,
                  sortable.list(h.ol.class("m-0 flex list-none flex-col gap-2 p-0")).children(
                    ...rows.map((row, index) => {
                      const id = ids[index] ?? `${options.path}:row-${index}`
                      const rowIssue = options.issues.find(
                        (candidate) => candidate.field === `${options.path}[${index}]`,
                      )
                      return sortable
                        .item({ element: h.li, id })
                        .class("rounded-[var(--radius-card)] border border-hairline bg-card p-3")
                        .attr("data-list-row", "")
                        .children(
                          h.div.class("mb-2 flex items-center justify-between gap-2").children(
                            h.span
                              .class(
                                "font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                              )
                              .children(`${options.spec.itemLabel} ${index + 1}`),
                            h.div.class("flex items-center gap-1").children(
                              sortable
                                .handle({ element: h.button, id })
                                .class(
                                  "grid size-8 place-items-center rounded-md border border-hairline bg-card text-sm text-ink-3 hover:bg-surface hover:text-ink",
                                )
                                .attr(
                                  "aria-label",
                                  `Reorder ${options.spec.itemLabel} ${index + 1}`,
                                )
                                .children("⠿"),
                              h.button
                                .class(
                                  "grid size-8 place-items-center rounded-md border border-hairline bg-card text-sm text-ink-3 transition-colors hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40",
                                )
                                .attr("type", "button")
                                .attr("aria-label", `Remove ${options.spec.itemLabel} ${index + 1}`)
                                .disabled(disabled || rows.length <= min)
                                .on("click", () =>
                                  options.onChange(removeListRow(options.path, rows, index)),
                                )
                                .children("×"),
                            ),
                          ),
                          h.div.class("grid gap-3 sm:grid-cols-2").children(
                            ...Object.entries(options.spec.item).map(([key, itemSpec]) =>
                              options.renderer(h, {
                                path: `${options.path}[${index}].${key}`,
                                spec: itemSpec,
                                value: row[key],
                                issues: options.issues,
                                disabled,
                                onChange: (next) =>
                                  options.onChange(
                                    updateListRow(options.path, rows, index, key, next),
                                  ),
                              }),
                            ),
                          ),
                          rowIssue === undefined
                            ? null
                            : h.p
                                .class("mt-2 font-medium text-bad")
                                .attr("role", "alert")
                                .children(rowIssue.message),
                        )
                    }),
                  ),
                  sortable
                    .status(h.p.class("sr-only"))
                    .children(announcementText(options.spec.itemLabel, ids, sortable.announcement)),
                ),
            }),
            h.div.class("flex items-center justify-between gap-2").children(
              h.p
                .class("m-0 font-mono text-[11px] text-ink-3")
                .children(`${last} ${last === 1 ? "row" : "rows"}`),
              h.button
                .class(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-xs font-medium text-ink-2 transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40",
                )
                .attr("type", "button")
                .attr("aria-label", `Add ${options.spec.itemLabel.toLowerCase()}`)
                .disabled(disabled || rows.length >= max)
                .on("click", () => options.onChange(addListRow(options.path, options.spec, rows)))
                .children(`Add ${options.spec.itemLabel.toLowerCase()}`),
            ),
          ),
          options.spec.hint === undefined
            ? null
            : field.description(h.p.class(hintClass)).children(options.spec.hint),
          issue === undefined
            ? null
            : field.error(h.div.class(errorClass))?.children(issue.message),
        ),
  })
}
