import type { FileAccept, Result } from "@liteutils/toolkit"

/** Live jobs only re-run while the staged input stays small. */
export const LIVE_JOB_MAX_BYTES = 25 * 1024 * 1024

export type JobRunStatus =
  | "idle"
  | "preparingEngine"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled"

export interface JobInspectFact {
  readonly label: string
  readonly value: string
}

export interface JobFileLike {
  readonly name: string
  readonly size: number
}

const TOKEN_LABELS: Readonly<Record<string, string>> = {
  image: "images",
  pdf: "PDFs",
  video: "videos",
  audio: "audio files",
  zip: "ZIP archives",
  font: "fonts",
  svg: "SVGs",
  csv: "CSV files",
  json: "JSON files",
  text: "text files",
  markdown: "Markdown files",
  any: "files",
}

const unique = (values: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set(values)]

const listLabel = (values: ReadonlyArray<string>): string => {
  if (values.length <= 1) return values[0] ?? "files"
  if (values.length === 2) return `${values[0]} or ${values[1]}`
  return `${values.slice(0, -1).join(", ")} or ${values.at(-1)}`
}

/** "PDFs", "images or SVGs", from the job's accept tokens. */
export const acceptLabel = (accepts: FileAccept): string => {
  const labels = accepts.tokens
    .map((token) => TOKEN_LABELS[token])
    .filter((label): label is string => label !== undefined)
  if (labels.length > 0) return listLabel(unique(labels))
  if (accepts.extensions.length > 0) {
    return listLabel(
      unique(accepts.extensions.map((extension) => extension.replace(/^\./u, "").toUpperCase())),
    )
  }
  return "files"
}

export const dropHeading = (primaryAction: string, accepts: FileAccept): string =>
  `Drop ${acceptLabel(accepts)} to ${primaryAction.toLowerCase()}`

export const fileTypeLabel = (accepts: FileAccept): string => {
  if (accepts.extensions.length > 0) {
    return `Accepts ${accepts.extensions.join(", ")}`
  }
  if (accepts.mimes.length > 0) return `Accepts ${accepts.mimes.join(", ")}`
  return "Any file type"
}

const normalizeMime = (value: string): string => value.split(";", 1)[0]?.trim().toLowerCase() ?? ""

const tokenMatches = (token: string, name: string, mime: string): boolean => {
  if (token === "any") return true
  if (token === "image") return mime.startsWith("image/")
  if (token === "video") return mime.startsWith("video/")
  if (token === "audio") return mime.startsWith("audio/")
  if (token === "text" || token === "markdown") return mime.startsWith("text/")
  if (token === "pdf") return mime === "application/pdf" || name.endsWith(".pdf")
  if (token === "svg") return mime === "image/svg+xml" || name.endsWith(".svg")
  if (token === "zip") return mime === "application/zip" || name.endsWith(".zip")
  if (token === "csv") return mime === "text/csv" || name.endsWith(".csv")
  if (token === "json") return mime === "application/json" || name.endsWith(".json")
  if (token === "font") return mime.startsWith("font/") || /\.(?:woff2?|ttf|otf)$/u.test(name)
  return mime === token
}

/** Whether a picked or Desk file fits the job's declared accepts. */
export const matchesJobFile = (
  accepts: FileAccept,
  file: { readonly name: string; readonly mime?: string | undefined },
): boolean => {
  const name = file.name.toLowerCase()
  const mime = normalizeMime(file.mime ?? "")

  const byExtension = accepts.extensions.some((extension) => {
    const token = extension.trim().toLowerCase()
    if (token.length === 0) return false
    return name.endsWith(token.startsWith(".") ? token : `.${token}`)
  })
  if (byExtension) return true

  const byMime = accepts.mimes.some((pattern) => {
    const token = pattern.trim().toLowerCase()
    if (token === "*/*" || token === "*") return true
    if (token.endsWith("/*")) return mime.startsWith(token.slice(0, -1))
    return mime === token
  })
  if (byMime) return true

  if (accepts.tokens.length === 0) return true
  return accepts.tokens.some((token) => tokenMatches(token, name, mime))
}

const extensionMime = (name: string): string => {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase()
  switch (extension) {
    case ".pdf":
      return "application/pdf"
    case ".png":
      return "image/png"
    case ".jpg":
    case ".jpeg":
      return "image/jpeg"
    case ".webp":
      return "image/webp"
    case ".svg":
      return "image/svg+xml"
    case ".zip":
      return "application/zip"
    case ".csv":
      return "text/csv"
    case ".json":
      return "application/json"
    case ".txt":
    case ".md":
      return "text/plain"
    default:
      return ""
  }
}

export const mimeForName = (name: string): string => extensionMime(name)

export const totalBytes = (files: ReadonlyArray<JobFileLike>): number =>
  files.reduce((sum, file) => sum + file.size, 0)

const bytes = (value: number): string => {
  if (!Number.isFinite(value) || value < 0) return "0 B"
  if (value < 1024) return `${Math.round(value)} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export const formatBytes = bytes

const pageCount = (facts: ReadonlyArray<JobInspectFact>): number | undefined => {
  let pages: number | undefined
  for (const fact of facts) {
    if (!/^(?:pages?|page count)$/iu.test(fact.label.trim())) continue
    const match = /(\d[\d,]*)/u.exec(fact.value)
    if (match === null) continue
    const parsed = Number.parseInt(match[1]?.replaceAll(",", "") ?? "", 10)
    if (Number.isFinite(parsed)) pages = (pages ?? 0) + parsed
  }
  return pages
}

export interface JobStatusInput {
  readonly status: JobRunStatus
  readonly stage: string
  readonly progress: number
  readonly files: ReadonlyArray<{
    readonly name: string
    readonly size: number
    readonly facts?: ReadonlyArray<JobInspectFact> | undefined
  }>
  readonly resultFiles?: ReadonlyArray<{ readonly name: string; readonly size: number }> | undefined
  readonly resultBytes: number
  readonly accepts: FileAccept
  readonly primaryAction: string
  readonly error: string | null
}

/** The one status line sentence for the current job state. */
export const jobStatus = (
  input: JobStatusInput,
): { readonly label: string; readonly tone: "idle" | "run" | "done" | "warn" } => {
  const count = input.files.length
  const files = unique(input.files.map((file) => file.name))
  if (input.status === "preparingEngine" || input.status === "processing") {
    const stage = input.stage.length > 0 ? input.stage : input.primaryAction
    return { label: `${stage}… ${Math.round(input.progress)}%`, tone: "run" }
  }
  if (input.status === "failed") {
    return { label: `Failed · ${input.error ?? "The job did not finish."}`, tone: "warn" }
  }
  if (input.status === "cancelled") {
    return { label: "Cancelled · the files are still here", tone: "warn" }
  }
  if (input.status === "completed") {
    const outputs = input.resultFiles ?? []
    const first = outputs[0]?.name ?? "result"
    return {
      label: `Done · ${first}${outputs.length > 1 ? ` +${outputs.length - 1}` : ""} · ${bytes(input.resultBytes)}`,
      tone: "done",
    }
  }
  if (count === 0) {
    return {
      label: `Add ${acceptLabel(input.accepts)} to ${input.primaryAction.toLowerCase()}`,
      tone: "idle",
    }
  }
  const pages = input.files.every((file) => file.facts !== undefined)
    ? pageCount(input.files.flatMap((file) => [...(file.facts ?? [])]))
    : undefined
  const size = bytes(totalBytes(input.files))
  const duplicates = files.length < count ? ` · ${files.length} unique` : ""
  return {
    label: `${count} ${count === 1 ? "file" : "files"}${pages === undefined ? "" : ` · ${pages} ${pages === 1 ? "page" : "pages"}`} · ${size}${duplicates}`,
    tone: "done",
  }
}

export const runLabel = (status: JobRunStatus, primaryAction: string): string => {
  if (status === "failed") return "Retry"
  if (status === "completed") return "Run again"
  if (status === "processing" || status === "preparingEngine") return `${primaryAction}…`
  return primaryAction
}

/**
 * UI_SPEC §4: a one-file job with several staged files reads as the batch
 * action ("Compress 12 images") because the primary button creates a stack.
 */
export const runManyLabel = (
  primaryAction: string,
  accepts: FileAccept,
  count: number,
): string => {
  const noun = `${count} ${acceptLabel(accepts)}`
  // "Compress 12 images" reads as an action; a phrase with its own object
  // ("Wipe metadata") keeps a separator so the label stays grammatical.
  return primaryAction.includes(" ")
    ? `${primaryAction} · ${noun}`
    : `${primaryAction} ${noun}`
}

export const isRunStatus = (status: JobRunStatus): boolean =>
  status === "preparingEngine" || status === "processing"

/** Live runs are only sensible with a small total input. */
export const canRunLive = (files: ReadonlyArray<JobFileLike>, ready: boolean): boolean =>
  ready && totalBytes(files) <= LIVE_JOB_MAX_BYTES

export const outputFileCount = (result: Result | undefined): number =>
  result === undefined ? 0 : result.blocks.filter((block) => block.kind === "file").length

export const outputBytes = (result: Result | undefined): number => {
  if (result === undefined) return 0
  return result.blocks.reduce((sum, block) => {
    if (block.kind !== "file") return sum
    const size = block.data instanceof Blob ? block.data.size : 0
    return sum + size
  }, 0)
}

const baseName = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? name : name.slice(0, dot)
}

/** `merged.pdf` becomes `merged.zip`; a missing result gets the tool label. */
export const zipNameFor = (result: Result | undefined, fallback: string): string => {
  const first = result?.blocks.find((block) => block.kind === "file")
  const stem = first === undefined ? fallback : baseName(first.name)
  const safe = stem.replace(/[\\/:*?"<>|]+/gu, "-").trim()
  return `${safe.length === 0 ? "results" : safe}.zip`
}

const safeName = (name: string): string =>
  name
    .replace(/[\\/:*?"<>|]+/gu, "-")
    .replace(/^\.+/u, "")
    .trim() || "file"

/** Keep every entry unique so a ZIP never has two identical paths. */
export const uniqueZipNames = (names: ReadonlyArray<string>): ReadonlyArray<string> => {
  const seen = new Set<string>()
  return names.map((raw) => {
    const name = safeName(raw)
    if (!seen.has(name)) {
      seen.add(name)
      return name
    }
    const dot = name.lastIndexOf(".")
    const stem = dot <= 0 ? name : name.slice(0, dot)
    const extension = dot <= 0 ? "" : name.slice(dot)
    let suffix = 2
    while (seen.has(`${stem}-${suffix}${extension}`)) suffix += 1
    const next = `${stem}-${suffix}${extension}`
    seen.add(next)
    return next
  })
}
