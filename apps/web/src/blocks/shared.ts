import { Html } from "effect/ui/html"
import type { CodeLanguage, Tone } from "@liteutils/toolkit"
import { fmt } from "@liteutils/toolkit"

/** The shared card surface every result block sits on. */
export const surfaceClass =
  "overflow-hidden rounded-[var(--radius-field)] border border-hairline bg-card-2"

/** Header rows across surfaces: title on the left, actions on the right. */
export const headerClass =
  "flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-3 py-1.5 text-xs text-ink-3"

export const bodyClass = "p-3"

export const blockTitleClass = "m-0 text-sm font-semibold text-ink"

export const monoClass = "font-mono text-[13px] leading-relaxed"

export const mutedTextClass = "m-0 text-xs text-ink-3"

export const actionRowClass = "flex flex-wrap items-center gap-2"

const toneSurfaces: Readonly<Record<Tone, string>> = {
  neutral: "bg-accent-soft",
  good: "bg-ok/10",
  warn: "bg-warn/10",
  bad: "bg-bad/10",
}

const toneValues: Readonly<Record<Tone, string>> = {
  neutral: "text-ink",
  good: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
}

export const toneSurface = (tone: Tone | undefined): string =>
  tone === undefined ? toneSurfaces.neutral : toneSurfaces[tone]

export const toneValue = (tone: Tone | undefined): string =>
  tone === undefined ? toneValues.neutral : toneValues[tone]

export type MimeGroup = "image" | "audio" | "video" | "pdf" | "other"

export const mimeGroup = (mime: string): MimeGroup => {
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("audio/")) return "audio"
  if (mime.startsWith("video/")) return "video"
  if (mime === "application/pdf") return "pdf"
  return "other"
}

export const formatBytes = (bytes: number): string => fmt.bytes(bytes)

/** A data URL keeps Copy and Download working without a request or a Blob URL. */
export const textDataUrl = (mime: string, text: string): string =>
  `data:${mime};charset=utf-8,${encodeURIComponent(text)}`

export const languageMime = (language: CodeLanguage): string => {
  switch (language) {
    case "json":
      return "application/json"
    case "css":
      return "text/css"
    case "html":
      return "text/html"
    case "xml":
      return "application/xml"
    case "svg":
      return "image/svg+xml"
    case "sql":
      return "application/sql"
    case "yaml":
      return "application/yaml"
    case "js":
      return "text/javascript"
    case "ts":
      return "text/typescript"
    case "markdown":
      return "text/markdown"
    case "csv":
      return "text/csv"
    case "text":
      return "text/plain"
    default:
      return "text/plain"
  }
}

export const languageLabel = (language: CodeLanguage): string =>
  language === "js" ? "JavaScript" : language === "ts" ? "TypeScript" : language.toUpperCase()

const csvCell = (value: string): string =>
  /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value

/** RFC 4180-style CSV; the host writes the Download itself from this text. */
export const tableCsv = (
  header: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): string => [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")

export const tableTsv = (
  header: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): string => [header, ...rows].map((row) => row.join("\t")).join("\n")

/** A same-page anchor; no request or navigation leaves the page. */
export const DownloadLink = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly href: string
    readonly name: string
    readonly label: string
    readonly className?: string | undefined
  },
) =>
  h.a
    .class(
      options.className ??
        "inline-flex h-7 items-center rounded-md border border-hairline bg-card px-2 text-[11px] font-medium text-ink-2 no-underline hover:bg-surface",
    )
    .attr("href", options.href)
    .attr("download", options.name)
    .children(options.label)

export const uniqueId = (prefix: string, key: string): string =>
  `${prefix}-${key.replace(/[^a-zA-Z0-9_-]/g, "-")}`
