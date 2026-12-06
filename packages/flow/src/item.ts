import { toText, type Result, type TextFormat } from "@liteutils/toolkit"

/**
 * One value flowing between steps (CONTRACTS §11.2). Items carry the stack
 * input they descend from so a failure can end only that input's lineage.
 */
export type Item =
  | {
      readonly type: "text"
      readonly id: string
      readonly source: string
      readonly format: TextFormat
      readonly text: string
      readonly path: string
    }
  | {
      readonly type: "file"
      readonly id: string
      readonly source: string
      readonly file: File
      readonly path: string
    }

let itemSequence = 0

const nextItemId = (prefix: string): string => {
  itemSequence += 1
  return `${prefix}-${itemSequence.toString(36)}`
}

export interface TextItemInput {
  readonly text: string
  readonly format?: TextFormat
  readonly path?: string
  readonly source?: string
  readonly id?: string
}

export const textItem = ({
  text,
  format = "text",
  path,
  source = "",
  id,
}: TextItemInput): Item => ({
  type: "text",
  id: id ?? nextItemId("text"),
  source,
  format,
  text,
  path: path ?? `result.${extensionForFormat(format)}`,
})

export interface FileItemInput {
  readonly file: File
  readonly path?: string
  readonly source?: string
  readonly id?: string
}

export const fileItem = ({ file, path, source = "", id }: FileItemInput): Item => ({
  type: "file",
  id: id ?? nextItemId("file"),
  source,
  file,
  path: path ?? file.name,
})

export const pathStem = (path: string): string => {
  const name = path.split("/").at(-1) ?? path
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? name : name.slice(0, dot)
}

export const pathExtension = (path: string): string => {
  const name = path.split("/").at(-1) ?? path
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase()
}

const EXTENSION_FOR_FORMAT: Readonly<Record<TextFormat, string>> = {
  text: "txt",
  json: "json",
  csv: "csv",
  tsv: "tsv",
  markdown: "md",
  html: "html",
  xml: "xml",
  yaml: "yaml",
  css: "css",
  js: "js",
  sql: "sql",
  svg: "svg",
}

const FORMAT_FOR_EXTENSION: Readonly<Record<string, TextFormat>> = {
  txt: "text",
  log: "text",
  json: "json",
  csv: "csv",
  tsv: "tsv",
  md: "markdown",
  markdown: "markdown",
  html: "html",
  htm: "html",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
  css: "css",
  js: "js",
  ts: "js",
  sql: "sql",
  svg: "svg",
}

export const extensionForFormat = (format: TextFormat): string => EXTENSION_FOR_FORMAT[format]

export const formatForPath = (path: string, fallback: TextFormat = "text"): TextFormat =>
  FORMAT_FOR_EXTENSION[pathExtension(path)] ?? fallback

export const formatForMime = (
  mime: string,
  path = "",
  fallback: TextFormat = "text",
): TextFormat => {
  const value = mime.toLowerCase()
  if (value === "application/json") return "json"
  if (value === "text/csv") return "csv"
  if (value === "text/tab-separated-values") return "tsv"
  if (value === "text/markdown") return "markdown"
  if (value === "text/html") return "html"
  if (value === "image/svg+xml") return "svg"
  return formatForPath(path, fallback)
}

export interface ResultItemsOptions {
  readonly source?: string
  readonly path?: string
  readonly format?: TextFormat
}

/**
 * Turn a step result into items. File blocks become file items; a primary
 * text (or the result's text when there are no files) becomes one text item.
 * Other blocks stay on the result for display and never travel.
 */
export const itemsFromResult = (
  result: Result,
  { source = "", path, format = "text" }: ResultItemsOptions = {},
): ReadonlyArray<Item> => {
  const items: Array<Item> = []
  for (const block of result.blocks) {
    if (block.kind !== "file") continue
    const file =
      block.data instanceof File
        ? block.data
        : new File([block.data], block.name, { type: block.mime })
    items.push(fileItem({ file, source, path: block.name }))
  }
  if (result.primaryText !== undefined) {
    items.push(
      textItem({
        text: result.primaryText,
        format,
        source,
        ...(path === undefined ? {} : { path }),
      }),
    )
  } else if (items.length === 0) {
    const text = toText(result)
    if (text.length > 0) {
      items.push(
        textItem({
          text,
          format,
          source,
          ...(path === undefined ? {} : { path }),
        }),
      )
    }
  }
  return items
}

export const sourceOf = (items: ReadonlyArray<Item>): string => items[0]?.source ?? ""
