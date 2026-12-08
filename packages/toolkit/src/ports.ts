/**
 * Chain ports (CONTRACTS §11.1).
 *
 * A port is what a tool takes or gives in a recipe or stack. The catalog
 * generator derives one for every index entry, so the planner never loads an
 * implementation to decide whether two steps fit.
 */

export type TextFormat =
  | "text"
  | "json"
  | "csv"
  | "tsv"
  | "markdown"
  | "html"
  | "xml"
  | "yaml"
  | "css"
  | "js"
  | "sql"
  | "svg"

export type AcceptToken =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "zip"
  | "font"
  | "svg"
  | "csv"
  | "json"
  | "text"
  | "markdown"
  | "docx"
  | "pptx"
  | "any"

export type Port =
  | { readonly type: "none" }
  | { readonly type: "text"; readonly formats: ReadonlyArray<TextFormat> }
  | {
      readonly type: "files"
      readonly tokens: ReadonlyArray<AcceptToken>
      readonly arity: "one" | "many"
    }
  | { readonly type: "unknown" }

export interface Io {
  readonly in: Port
  readonly out: Port
}

export const TEXT_FORMATS: ReadonlyArray<TextFormat> = [
  "text",
  "json",
  "csv",
  "tsv",
  "markdown",
  "html",
  "xml",
  "yaml",
  "css",
  "js",
  "sql",
  "svg",
]

/** The file token a text format turns into through `text-to-file`. */
export const TOKEN_FOR_TEXT_FORMAT: Readonly<Record<TextFormat, AcceptToken>> = {
  text: "text",
  json: "json",
  csv: "csv",
  tsv: "csv",
  markdown: "markdown",
  html: "text",
  xml: "text",
  yaml: "text",
  css: "text",
  js: "text",
  sql: "text",
  svg: "svg",
}

/** The text format a legacy accept token feeds into a text port. */
export const TEXT_FORMAT_FOR_TOKEN: Readonly<Record<AcceptToken, TextFormat | null>> = {
  image: null,
  pdf: null,
  video: null,
  audio: null,
  zip: null,
  font: null,
  svg: "svg",
  csv: "csv",
  json: "json",
  text: "text",
  markdown: "markdown",
  docx: null,
  pptx: null,
  any: null,
}

/** Formats that the planner can read out of a text file. */
export const TEXT_LIKE_TOKENS: ReadonlyArray<AcceptToken> = [
  "text",
  "csv",
  "json",
  "markdown",
  "svg",
]
