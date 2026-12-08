/**
 * Typed result blocks (ADR 0003).
 *
 * Blocks are plain structured-cloneable data: no functions, no class instances
 * except `Blob`. The order of the blocks is meaning: the first block is the
 * answer.
 */

export type Tone = "neutral" | "good" | "warn" | "bad"

export type CodeLanguage =
  | "text"
  | "json"
  | "css"
  | "html"
  | "xml"
  | "svg"
  | "sql"
  | "yaml"
  | "js"
  | "ts"
  | "markdown"
  | "csv"

export interface MetricBlock {
  readonly kind: "metric"
  readonly label: string
  readonly value: string
  readonly caption?: string
  readonly tone?: Tone
}

export interface StatItem {
  readonly label: string
  readonly value: string
  readonly caption?: string
  readonly tone?: Tone
}

export interface StatsBlock {
  readonly kind: "stats"
  readonly items: ReadonlyArray<StatItem>
}

export interface TableColumn {
  readonly label: string
  readonly align?: "start" | "end"
}

export interface TableBlock {
  readonly kind: "table"
  readonly title?: string
  readonly columns: ReadonlyArray<TableColumn>
  readonly rows: ReadonlyArray<ReadonlyArray<string>>
  readonly csvName?: string
}

export type ChartType = "bar" | "stacked-bar" | "line" | "pie"

export interface ChartSeries {
  readonly label: string
  readonly values: ReadonlyArray<number>
}

export interface ChartBlock {
  readonly kind: "chart"
  readonly title: string
  readonly type: ChartType
  readonly categories: ReadonlyArray<string>
  readonly series: ReadonlyArray<ChartSeries>
  readonly format: "number" | "currency" | "percent"
  readonly currency?: string
}

export interface CodeBlock {
  readonly kind: "code"
  readonly language: CodeLanguage
  readonly code: string
  readonly fileName?: string
}

export interface TextBlock {
  readonly kind: "text"
  readonly text: string
  readonly mono?: boolean
  readonly fileName?: string
}

export interface DiffLine {
  readonly op: "add" | "del" | "same"
  readonly text: string
}

export interface DiffBlock {
  readonly kind: "diff"
  readonly lines: ReadonlyArray<DiffLine>
}

export interface JsonBlock {
  readonly kind: "json"
  readonly value: unknown
}

export interface Swatch {
  readonly value: string
  readonly label?: string
}

export interface SwatchesBlock {
  readonly kind: "swatches"
  readonly colors: ReadonlyArray<Swatch>
}

export interface ListItem {
  readonly primary: string
  readonly secondary?: string
  readonly copy?: string
}

export interface ListBlock {
  readonly kind: "list"
  readonly items: ReadonlyArray<ListItem>
}

export interface SvgBlock {
  readonly kind: "svg"
  readonly svg: string
  readonly alt: string
  readonly fileName?: string
}

export interface HtmlBlock {
  readonly kind: "html"
  readonly html: string
  readonly sanitized: true
  /**
   * The preview is still sandboxed with an opaque origin, but inline scripts
   * are allowed. Only a tool that generates the whole document itself (the
   * code playground) opts in; the default stays script-free.
   */
  readonly allowScripts?: true
}

export interface FileBlock {
  readonly kind: "file"
  readonly name: string
  readonly mime: string
  readonly data: Blob
  readonly caption?: string
}

export interface NoticeBlock {
  readonly kind: "notice"
  readonly tone: "info" | "warn" | "error"
  readonly title: string
  readonly body?: string
}

export type Block =
  | MetricBlock
  | StatsBlock
  | TableBlock
  | ChartBlock
  | CodeBlock
  | TextBlock
  | DiffBlock
  | JsonBlock
  | SwatchesBlock
  | ListBlock
  | SvgBlock
  | HtmlBlock
  | FileBlock
  | NoticeBlock

export interface Result {
  readonly blocks: ReadonlyArray<Block>
  /** What Copy copies and a recipe step passes on. */
  readonly primaryText?: string
}

export type MetricOptions = Omit<MetricBlock, "kind" | "label" | "value">
export type StatsOptions = Omit<StatItem, "label" | "value">
export type TableOptions = Omit<TableBlock, "kind" | "columns" | "rows">
export type CodeOptions = Omit<CodeBlock, "kind" | "language" | "code">
export type TextOptions = Omit<TextBlock, "kind" | "text">
export type FileOptions = Omit<FileBlock, "kind" | "name" | "mime" | "data">
export type SvgOptions = Omit<SvgBlock, "kind" | "svg" | "alt">
export type HtmlOptions = { readonly allowScripts?: true }
export type ChartSpec = Omit<ChartBlock, "kind">

export type StatInput =
  | StatItem
  | readonly [label: string, value: string]
  | readonly [label: string, value: string, options: StatsOptions]

export type TableColumnInput = string | TableColumn
export type SwatchInput = string | Swatch
export type ListItemInput = string | ListItem

const isStatTuple = (
  item: StatInput,
): item is
  | readonly [label: string, value: string]
  | readonly [label: string, value: string, options: StatsOptions] => Array.isArray(item)

const statOf = (item: StatInput): StatItem => {
  if (isStatTuple(item)) {
    const [label, value, options] = item
    return options === undefined ? { label, value } : { label, value, ...options }
  }
  return item
}

const columnOf = (column: TableColumnInput): TableColumn =>
  typeof column === "string" ? { label: column } : column

const swatchOf = (color: SwatchInput): Swatch =>
  typeof color === "string" ? { value: color } : color

const listItemOf = (item: ListItemInput): ListItem =>
  typeof item === "string" ? { primary: item } : item

/** Constructors keep tool code short while keeping every block typed. */
export const B = {
  metric: (label: string, value: string, opts?: MetricOptions): MetricBlock => ({
    kind: "metric",
    label,
    value,
    ...opts,
  }),

  stats: (items: ReadonlyArray<StatInput>, opts?: StatsOptions): StatsBlock => ({
    kind: "stats",
    items: items.map((item) => ({ ...statOf(item), ...opts })),
  }),

  table: (
    columns: ReadonlyArray<TableColumnInput>,
    rows: ReadonlyArray<ReadonlyArray<string>>,
    opts?: TableOptions,
  ): TableBlock => ({
    kind: "table",
    columns: columns.map(columnOf),
    rows,
    ...opts,
  }),

  chart: (spec: ChartSpec): ChartBlock => ({ kind: "chart", ...spec }),

  code: (language: CodeLanguage, code: string, opts?: CodeOptions): CodeBlock => ({
    kind: "code",
    language,
    code,
    ...opts,
  }),

  text: (text: string, opts?: TextOptions): TextBlock => ({ kind: "text", text, ...opts }),

  diff: (lines: ReadonlyArray<DiffLine>): DiffBlock => ({ kind: "diff", lines }),

  json: (value: unknown): JsonBlock => ({ kind: "json", value }),

  swatches: (colors: ReadonlyArray<SwatchInput>): SwatchesBlock => ({
    kind: "swatches",
    colors: colors.map(swatchOf),
  }),

  list: (items: ReadonlyArray<ListItemInput>): ListBlock => ({
    kind: "list",
    items: items.map(listItemOf),
  }),

  svg: (svg: string, alt: string, opts?: SvgOptions): SvgBlock => ({
    kind: "svg",
    svg,
    alt,
    ...opts,
  }),

  html: (html: string, opts?: HtmlOptions): HtmlBlock => ({
    kind: "html",
    html,
    sanitized: true,
    ...opts,
  }),

  file: (name: string, mime: string, data: Blob, opts?: FileOptions): FileBlock => ({
    kind: "file",
    name,
    mime,
    data,
    ...opts,
  }),

  notice: (tone: NoticeBlock["tone"], title: string, body?: string): NoticeBlock =>
    body === undefined ? { kind: "notice", tone, title } : { kind: "notice", tone, title, body },
}
