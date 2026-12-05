import { View } from "effect/ui"
import { Html } from "effect/ui/html"
import type { FileArtifact } from "@liteutils/domain"
import type { ToolOutput } from "./toolUi.ts"
import {
  looksLikeDiff,
  parseColors,
  parseJson,
  parseStats,
  parseTable,
  primaryMetric,
  type Stat,
} from "./toolResult.ts"

export interface ToolResultOptions {
  readonly text: string
  readonly outputs: ReadonlyArray<FileArtifact>
  readonly kinds: ReadonlyArray<ToolOutput>
}

const MONO = "font-mono text-[13px] leading-relaxed"

const surface =
  "overflow-hidden rounded-[var(--radius-field)] border border-hairline bg-card-2"

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

const mimeGroup = (mime: string): "image" | "audio" | "video" | "pdf" | "other" => {
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("audio/")) return "audio"
  if (mime.startsWith("video/")) return "video"
  if (mime === "application/pdf") return "pdf"
  return "other"
}

const ArtifactView = <Msg,>(h: Html.H<Msg>, artifact: FileArtifact) => {
  const url = artifact.objectUrl
  const group = mimeGroup(artifact.mime)
  const caption = h.div
    .class("flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3")
    .children(
      h.span.class("min-w-0 truncate font-medium text-ink-2").children(artifact.name),
      h.span.class("shrink-0 font-mono").children(formatBytes(artifact.size)),
    )

  const body =
    url === undefined
      ? h.p.class("m-0 text-sm text-ink-3").children("This result has no preview.")
      : group === "image"
        ? h.img
            .class(
              "mx-auto block max-h-[28rem] max-w-full rounded-[var(--radius-field)] border border-hairline bg-canvas-2",
            )
            .attr("src", url)
            .attr("alt", artifact.name)
        : group === "audio"
          ? h.audio
              .class("w-full")
              .attr("controls", "")
              .attr("src", url)
              .attr("aria-label", artifact.name)
          : group === "video"
            ? h.video
                .class(
                  "mx-auto block max-h-[28rem] w-full rounded-[var(--radius-field)] border border-hairline bg-black",
                )
                .attr("controls", "")
                .attr("src", url)
                .attr("aria-label", artifact.name)
            : group === "pdf"
              ? h.iframe
                  .class(
                    "h-[28rem] w-full rounded-[var(--radius-field)] border border-hairline bg-canvas-2",
                  )
                  .attr("src", url)
                  .attr("title", artifact.name)
              : h.p
                  .class("m-0 text-sm text-ink-3")
                  .children("This file type has no inline preview. Download it below.")

  return h.div
    .key(artifact.id)
    .class(`${surface} flex flex-col gap-2 p-3`)
    .children(
      body,
      h.div
        .class("flex flex-wrap items-center justify-between gap-2 px-1")
        .children(
          caption,
          url === undefined
            ? null
            : h.a
                .class(
                  "inline-flex h-8 items-center rounded-md border border-hairline bg-card px-2.5 text-xs font-medium text-accent no-underline hover:bg-surface",
                )
                .attr("href", url)
                .attr("download", artifact.name)
                .children("Download"),
        ),
    )
}

const MetricView = <Msg,>(h: Html.H<Msg>, stat: Stat) =>
  h.div
    .class("flex flex-col gap-1 rounded-[var(--radius-card)] border border-hairline bg-accent-soft px-5 py-4")
    .children(
      h.p
        .class("m-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3")
        .children(stat.label),
      h.p
        .class(
          `m-0 font-semibold tracking-tight text-ink ${
            stat.value.length > 28 ? "text-lg break-all" : "text-3xl"
          }`,
        )
        .children(stat.value),
    )

const StatsView = <Msg,>(h: Html.H<Msg>, stats: ReadonlyArray<Stat>) =>
  h.dl
    .class("grid gap-x-6 gap-y-2 sm:grid-cols-2")
    .children(
      ...stats.map((stat) =>
        h.div
          .key(`${stat.label}-${stat.value}`)
          .class("flex min-w-0 flex-col gap-0.5 border-b border-hairline pb-2")
          .children(
            h.dt.class("m-0 text-xs text-ink-3").children(stat.label),
            h.dd.class(`m-0 min-w-0 break-words text-ink ${MONO}`).children(stat.value),
          ),
      ),
    )

const isNumeric = (value: string): boolean =>
  /^[-+]?[$€£]?\s?\d[\d,.\s]*%?$/.test(value.trim())

const TableView = <Msg,>(
  h: Html.H<Msg>,
  table: { readonly header: ReadonlyArray<string>; readonly rows: ReadonlyArray<ReadonlyArray<string>> },
) => {
  const numeric = table.header.map((_, column) =>
    table.rows.length > 0 && table.rows.every((row) => isNumeric(row[column] ?? "")),
  )
  return h.div
    .class(`${surface} overflow-auto`)
    .children(
      h.table
        .class("w-full border-collapse text-sm")
        .children(
          h.thead
            .class("bg-surface")
            .children(
              h.tr.children(
                ...table.header.map((cell, column) =>
                  h.th
                    .key(String(column))
                    .class(
                      `whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-ink-2 ${
                        numeric[column] === true ? "text-right" : ""
                      }`,
                    )
                    .children(cell),
                ),
              ),
            ),
          h.tbody.children(
            ...table.rows.map((row, index) =>
              h.tr
                .key(String(index))
                .class("border-t border-hairline")
                .children(
                  ...row.map((cell, column) =>
                    h.td
                      .key(String(column))
                      .class(
                        `px-3 py-1.5 align-top text-ink-2 ${
                          numeric[column] === true ? "text-right font-mono tabular-nums" : ""
                        }`,
                      )
                      .children(cell),
                  ),
                ),
            ),
          ),
        ),
    )
}

const CodeView = <Msg,>(h: Html.H<Msg>, text: string) => {
  const lines = text.split(/\r?\n/).length
  return h.div
    .class(surface)
    .children(
      h.div
        .class(
          "flex items-center justify-between gap-3 border-b border-hairline bg-surface px-3 py-1.5 text-xs text-ink-3",
        )
        .children(
          h.span.class("font-medium text-ink-2").children("Output"),
          h.span.class("font-mono").children(`${lines} ${lines === 1 ? "line" : "lines"}`),
        ),
      h.pre
        .class(
          "m-0 max-h-96 overflow-auto whitespace-pre-wrap break-words p-4 text-ink " + MONO,
        )
        .children(text),
    )
}

const DiffView = <Msg,>(h: Html.H<Msg>, text: string) =>
  h.div
    .class(`${surface} overflow-auto p-2`)
    .children(
      ...text.split(/\r?\n/).map((line, index) =>
        h.div
          .key(String(index))
          .class(
            `whitespace-pre-wrap break-words rounded px-2 font-mono text-[13px] leading-relaxed ${
              line.startsWith("+") && !line.startsWith("+++")
                ? "bg-ok/10 text-ink"
                : line.startsWith("-") && !line.startsWith("---")
                  ? "bg-bad/10 text-ink"
                  : "text-ink-2"
            }`,
          )
          .children(line.length === 0 ? " " : line),
      ),
    )

const ColorView = <Msg,>(h: Html.H<Msg>, text: string) => {
  const colors = parseColors(text)
  if (colors.length === 0) return null
  return h.div
    .class("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4")
    .children(
      ...colors.map((color) =>
        h.div
          .key(color)
          .class("flex min-w-0 items-center gap-2 rounded-[var(--radius-field)] border border-hairline bg-card p-1.5")
          .children(
            h.span
              .class("size-9 shrink-0 rounded-md border border-hairline-2")
              .attr("style", `background:${color}`),
            h.code.class("min-w-0 truncate font-mono text-xs text-ink-2").children(color),
          ),
      ),
    )
}

/**
 * The result card's body: file previews first (an image result should look
 * like an image), then the text receipt through the renderers the tool's hint
 * asks for. Falls back to the full text so nothing is ever hidden.
 *
 * It renders host nodes only, so its requirements are `never` (the default of
 * `View.Input`). An `unknown` here would erase the page's requirement channel
 * and break every mount.
 */
export const ToolResultView = <Msg,>(
  h: Html.H<Msg>,
  options: ToolResultOptions,
): View.Input<Msg> => {
  const text = options.text
  const kinds = options.kinds
  const blocks: Array<View.Input<Msg>> = []

  if (text.trim().length > 0) {
    const stats = parseStats(text)
    const metric = kinds.includes("metric") ? primaryMetric(stats) : undefined
    const rest = metric === undefined ? stats : stats.filter((stat) => stat !== metric)

    if (metric !== undefined) blocks.push(MetricView(h, metric))

    if (kinds.includes("table")) {
      const table = parseTable(text)
      if (table !== undefined) blocks.push(TableView(h, table))
    }

    if (kinds.includes("diff") && looksLikeDiff(text)) blocks.push(DiffView(h, text))

    if (kinds.includes("json")) {
      const parsed = parseJson(text)
      if (parsed !== undefined) blocks.push(CodeView(h, JSON.stringify(parsed.value, null, 2)))
    }

    if (kinds.includes("color")) {
      const colors = ColorView(h, text)
      if (colors !== null) blocks.push(colors)
    }

    if (kinds.includes("stats") && rest.length > 0) blocks.push(StatsView(h, rest))

    if (kinds.includes("code") || blocks.length === 0) {
      const exact = CodeView(h, text)
      blocks.push(
        blocks.length === 0
          ? exact
          : h.details
              .class(surface)
              .children(
                h.summary
                  .class(
                    "cursor-pointer list-none px-3 py-1.5 text-xs font-medium text-ink-3 hover:text-ink",
                  )
                  .children("Exact output"),
                h.div.class("border-t border-hairline").children(exact),
              ),
      )
    }
  }

  if (options.outputs.length === 0 && blocks.length === 0) return null

  return h.div
    .class("flex flex-col gap-3")
    .attr("data-testid", "tool-result")
    .children(
      ...options.outputs.map((artifact) => ArtifactView(h, artifact)),
      ...blocks,
    )
}
