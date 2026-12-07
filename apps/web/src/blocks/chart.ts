import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { ChartBlock } from "@liteutils/toolkit"
import { fmt } from "@liteutils/toolkit"
import { surfaceClass } from "./shared.ts"

const WIDTH = 640
const HEIGHT = 280
const MARGIN = { top: 28, right: 20, bottom: 48, left: 56 } as const
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom
const COLORS = [
  "var(--color-accent)",
  "var(--color-brand)",
  "var(--color-ok)",
  "var(--color-warn)",
  "var(--color-bad)",
] as const

const colorAt = (index: number): string => COLORS[index % COLORS.length] ?? COLORS[0]

/** Two decimals are invisible at this scale and keep the SVG compact. */
const coord = (value: number): string => String(Math.round(value * 100) / 100)

const formatFull = (block: ChartBlock, value: number): string => {
  switch (block.format) {
    case "currency":
      return fmt.currency(value, block.currency)
    case "percent":
      return fmt.percent(value)
    case "number":
      return fmt.number(value)
    default:
      return fmt.number(value)
  }
}

const formatAxis = (block: ChartBlock, value: number): string => {
  if (Math.abs(value) < 1000) return formatFull(block, value)
  const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
    style: block.format === "currency" ? "currency" : "decimal",
    currency: block.format === "currency" ? (block.currency ?? "USD") : undefined,
  }).format(value)
  return block.format === "percent" ? `${compact}%` : compact
}

const valuesOf = (block: ChartBlock): ReadonlyArray<number> =>
  block.series.flatMap((series) => series.values)

const bounds = (block: ChartBlock): { min: number; max: number } => {
  const values = valuesOf(block)
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  return max === min ? { min, max: min + 1 } : { min, max }
}

const scaleY = (block: ChartBlock, value: number): number => {
  const { min, max } = bounds(block)
  return MARGIN.top + PLOT_HEIGHT - ((value - min) / (max - min)) * PLOT_HEIGHT
}

const categoryX = (index: number, count: number): number =>
  count <= 1 ? MARGIN.left + PLOT_WIDTH / 2 : MARGIN.left + (index / (count - 1)) * PLOT_WIDTH

const arcPath = (cx: number, cy: number, radius: number, start: number, end: number): string => {
  const x1 = cx + radius * Math.cos(start)
  const y1 = cy + radius * Math.sin(start)
  const x2 = cx + radius * Math.cos(end)
  const y2 = cy + radius * Math.sin(end)
  const large = end - start > Math.PI ? 1 : 0
  return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
}

const Axis = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const { min, max } = bounds(block)
  const ticks = Array.from({ length: 5 }, (_, index) => min + ((max - min) * index) / 4)
  return h.g.attr("aria-hidden", "true").children(
    ...ticks.map((tick) => {
      const y = scaleY(block, tick)
      return h.g.key(String(tick)).children(
        h.line
          .class("chart-axis-line")
          .attr("x1", coord(MARGIN.left))
          .attr("x2", coord(MARGIN.left + PLOT_WIDTH))
          .attr("y1", coord(y))
          .attr("y2", coord(y)),
        h
          .el("text")
          .attr("class", "chart-axis-label")
          .attr("x", coord(MARGIN.left - 8))
          .attr("y", coord(y + 4))
          .attr("text-anchor", "end")
          .children(formatAxis(block, tick)),
      )
    }),
    h.line
      .class("chart-axis-base")
      .attr("x1", coord(MARGIN.left))
      .attr("x2", coord(MARGIN.left + PLOT_WIDTH))
      .attr("y1", coord(scaleY(block, 0)))
      .attr("y2", coord(scaleY(block, 0))),
  )
}

const CategoryLabels = <Msg>(h: Html.H<Msg>, block: ChartBlock, xOf: (index: number) => number) =>
  h.g.attr("aria-hidden", "true").children(
    ...block.categories.map((category, index) =>
      h
        .el("text")
        .key(String(index))
        .attr("class", "chart-category-label")
        .attr("x", coord(xOf(index)))
        .attr("y", coord(HEIGHT - MARGIN.bottom + 18))
        .attr("text-anchor", block.categories.length > 8 ? "end" : "middle")
        .attr(
          "transform",
          block.categories.length > 8
            ? `rotate(-28 ${coord(xOf(index))} ${HEIGHT - MARGIN.bottom + 18})`
            : "",
        )
        .children(category.length > 16 ? `${category.slice(0, 15)}…` : category),
    ),
  )

const BarChart = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const count = block.categories.length
  const seriesCount = Math.max(1, block.series.length)
  const band = PLOT_WIDTH / Math.max(1, count)
  const barWidth = (band * 0.72) / seriesCount
  const baseline = scaleY(block, 0)
  return h.g.children(
    ...block.categories.flatMap((category, categoryIndex) =>
      block.series.map((series, seriesIndex) => {
        const value = series.values[categoryIndex] ?? 0
        const x = MARGIN.left + categoryIndex * band + band * 0.14 + seriesIndex * barWidth
        const y = scaleY(block, value)
        const label = `${category}: ${series.label} ${formatFull(block, value)}`
        return h.g
          .key(`${categoryIndex}-${seriesIndex}`)
          .attr("tabindex", "0")
          .attr("role", "img")
          .attr("aria-label", label)
          .children(
            h.rect
              .class("chart-bar")
              .attr("x", coord(x))
              .attr("y", coord(Math.min(y, baseline)))
              .attr("width", coord(Math.max(1, barWidth - 2)))
              .attr("height", coord(Math.max(1, Math.abs(baseline - y))))
              .attr("fill", colorAt(seriesIndex)),
          )
      }),
    ),
  )
}

const StackedBarChart = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const count = block.categories.length
  const band = PLOT_WIDTH / Math.max(1, count)
  const barWidth = band * 0.66
  const baseline = scaleY(block, 0)
  return h.g.children(
    ...block.categories.map((category, categoryIndex) => {
      let positive = 0
      let negative = 0
      return h.g.key(String(categoryIndex)).children(
        h.el("title").children(category),
        ...block.series.map((series, seriesIndex) => {
          const value = series.values[categoryIndex] ?? 0
          const start = value >= 0 ? positive : negative
          const end = start + value
          if (value >= 0) positive = end
          else negative = end
          const y1 = scaleY(block, start)
          const y2 = scaleY(block, end)
          const label = `${category}: ${series.label} ${formatFull(block, value)}`
          return h.g
            .key(String(seriesIndex))
            .attr("tabindex", "0")
            .attr("role", "img")
            .attr("aria-label", label)
            .children(
              h.rect
                .class("chart-bar")
                .attr("x", coord(MARGIN.left + categoryIndex * band + band * 0.17))
                .attr("y", coord(Math.min(y1, y2)))
                .attr("width", coord(barWidth))
                .attr("height", coord(Math.max(1, Math.abs(y2 - y1))))
                .attr("fill", colorAt(seriesIndex)),
            )
        }),
        h.line
          .class("chart-axis-base")
          .attr("x1", coord(MARGIN.left + categoryIndex * band + band * 0.17))
          .attr("x2", coord(MARGIN.left + categoryIndex * band + band * 0.17 + barWidth))
          .attr("y1", coord(baseline))
          .attr("y2", coord(baseline)),
      )
    }),
  )
}

const LineChart = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const count = block.categories.length
  return h.g.children(
    ...block.series.map((series, seriesIndex) => {
      const points = block.categories.map((_, index) => ({
        x: categoryX(index, count),
        y: scaleY(block, series.values[index] ?? 0),
      }))
      const path = points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" ")
      return h.g.key(String(seriesIndex)).children(
        h.path.class("chart-line").attr("d", path).attr("stroke", colorAt(seriesIndex)),
        ...points.map((point, index) => {
          const label = `${block.categories[index] ?? ""}: ${series.label} ${formatFull(
            block,
            series.values[index] ?? 0,
          )}`
          return h.g
            .key(`${seriesIndex}-${index}`)
            .attr("tabindex", "0")
            .attr("role", "img")
            .attr("aria-label", label)
            .children(
              h.circle
                .class("chart-point")
                .attr("cx", coord(point.x))
                .attr("cy", coord(point.y))
                .attr("stroke", colorAt(seriesIndex)),
            )
        }),
      )
    }),
  )
}

const PieChart = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const totals = block.categories.map((_, index) =>
    block.series.reduce((sum, series) => sum + Math.max(0, series.values[index] ?? 0), 0),
  )
  const total = totals.reduce((sum, value) => sum + value, 0)
  if (total <= 0) {
    return h.g.children(
      h
        .el("text")
        .attr("class", "chart-empty")
        .attr("x", coord(WIDTH / 2))
        .attr("y", coord(HEIGHT / 2))
        .attr("text-anchor", "middle")
        .children("No data"),
    )
  }
  const cx = WIDTH / 2
  const cy = HEIGHT / 2
  const radius = Math.min(PLOT_HEIGHT, PLOT_WIDTH) / 2 - 6
  let angle = -Math.PI / 2
  return h.g.children(
    ...block.categories.map((category, index) => {
      const value = totals[index] ?? 0
      const next = angle + (value / total) * Math.PI * 2
      const label = `${category}: ${formatFull(block, value)}`
      const shape =
        block.categories.length === 1
          ? h.circle
              .attr("cx", coord(cx))
              .attr("cy", coord(cy))
              .attr("r", coord(radius))
              .attr("fill", colorAt(index))
          : h.path.attr("d", arcPath(cx, cy, radius, angle, next)).attr("fill", colorAt(index))
      angle = next
      return h.g
        .key(String(index))
        .attr("tabindex", "0")
        .attr("role", "img")
        .attr("aria-label", label)
        .children(shape.class("chart-slice"))
    }),
  )
}

const Legend = <Msg>(h: Html.H<Msg>, block: ChartBlock) => {
  const entries =
    block.type === "pie"
      ? block.categories.map((category, index) => ({ label: category, color: colorAt(index) }))
      : block.series.map((series, index) => ({ label: series.label, color: colorAt(index) }))
  if (entries.length <= 1 && block.type !== "pie") return null
  return h.ul
    .class("chart-legend")
    .attr("aria-label", "Legend")
    .children(
      ...entries.map((entry, index) =>
        h.li
          .key(String(index))
          .class("chart-legend-item")
          .children(
            h.span
              .class("chart-legend-swatch")
              .attr("aria-hidden", "true")
              .style({ background: entry.color }),
            entry.label,
          ),
      ),
    )
}

const HiddenTable = <Msg>(h: Html.H<Msg>, block: ChartBlock) =>
  h.table
    .class("sr-only")
    .children(
      h.caption.children(`${block.title} data`),
      h.thead.children(
        h.tr.children(
          h.th.attr("scope", "col").children("Category"),
          ...block.series.map((series) =>
            h.th.key(series.label).attr("scope", "col").children(series.label),
          ),
        ),
      ),
      h.tbody.children(
        ...block.categories.map((category, index) =>
          h.tr
            .key(String(index))
            .children(
              h.th.attr("scope", "row").children(category),
              ...block.series.map((series) =>
                h.td.key(series.label).children(formatFull(block, series.values[index] ?? 0)),
              ),
            ),
        ),
      ),
    )

/** Hand-rolled SVG. No chart library; the data table is the screen-reader copy. */
export const ChartBlockView = <Msg>(
  h: Html.H<Msg>,
  block: ChartBlock,
  key: string,
): View.Content<Msg> => {
  const titleId = `${key}-title`
  const xOf = (index: number): number =>
    block.type === "bar" || block.type === "stacked-bar"
      ? MARGIN.left + ((index + 0.5) / Math.max(1, block.categories.length)) * PLOT_WIDTH
      : categoryX(index, block.categories.length)

  const marks =
    block.type === "bar"
      ? BarChart(h, block)
      : block.type === "stacked-bar"
        ? StackedBarChart(h, block)
        : block.type === "line"
          ? LineChart(h, block)
          : PieChart(h, block)

  // effect/ui's SVG vocabulary omits title/text/desc, but the browser host
  // creates unknown tags inside an <svg> parent with the SVG namespace. Keep
  // the typed boundary here instead of widening every parent's requirements.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SVG host tag boundary
  return h.figure
    .key(key)
    .class(`${surfaceClass} chart-figure`)
    .attr("data-block-kind", "chart")
    .children(
      h.figcaption.class("chart-caption").children(block.title),
      h.svg
        .class("chart-svg")
        .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
        .attr("role", "img")
        .attr("aria-labelledby", titleId)
        .children(
          h.el("title").attr("id", titleId).children(block.title),
          h
            .el("desc")
            .children(
              `${block.type.replace("-", " ")} chart with ${block.categories.length} categories. The data table follows.`,
            ),
          Axis(h, block),
          marks,
          block.type === "pie" ? null : CategoryLabels(h, block, xOf),
        ),
      Legend(h, block),
      HiddenTable(h, block),
    ) as View.Content<Msg>
}
