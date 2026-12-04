import { Effect, Stream } from "effect"
import type { FileArtifact, ToolRunInput, ToolStreamEvent } from "@liteutils/domain"
import { ToolExecutionError } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import { rememberArtifactFile } from "./artifactStore.ts"

/**
 * The tool surface is deliberately smaller than the pipeline contract. A
 * handler returns text, files, or both; `defineTool` turns that into the
 * PROGRESS/OUTPUTS stream the machine expects and maps thrown errors to a
 * readable ToolExecutionError.
 */
export interface ToolResult {
  readonly text?: string
  readonly files?: ReadonlyArray<File>
}

export type ToolWork = (input: ToolRunInput) => ToolResult | string | Promise<ToolResult | string>

const messageOf = (cause: unknown): string => {
  if (cause instanceof Error) return cause.message
  if (typeof cause === "string") return cause
  return "The tool could not finish this input."
}

const normalize = (value: ToolResult | string): ToolResult =>
  typeof value === "string" ? { text: value } : value

let artifactSequence = 0

/** Create a downloadable artifact with a live object URL. */
export const artifactOf = (file: File, name = file.name): FileArtifact => {
  artifactSequence += 1
  const id = `out-${Date.now().toString(36)}-${artifactSequence}`
  rememberArtifactFile(id, file)
  return {
    id,
    name,
    mime: file.type || "application/octet-stream",
    size: file.size,
    objectUrl: URL.createObjectURL(file),
    createdAt: Date.now(),
  }
}

export const defineTool = (slug: string, work: ToolWork, stage = "Done"): ToolModule => ({
  slug,
  run: (input) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const result = yield* Effect.tryPromise({
          try: async () => normalize(await work(input)),
          catch: (cause) => new ToolExecutionError({ toolSlug: slug, message: messageOf(cause) }),
        })
        const outputs = (result.files ?? []).map((file) => artifactOf(file))
        const event: ToolStreamEvent = {
          type: "OUTPUTS",
          outputs,
          text: result.text ?? "",
        }
        const events: Array<ToolStreamEvent> = [
          { type: "PROGRESS", pct: 100, stage },
          event,
        ]
        return Stream.fromIterable(events)
      }),
    ),
})

/** A tool whose only output is text. */
export const defineTextTool = (
  slug: string,
  work: (text: string, input: ToolRunInput) => string | Promise<string>,
  stage = "Formatted",
): ToolModule =>
  defineTool(
    slug,
    async (input) => ({ text: await work(input.text, input) }),
    stage,
  )

/** A tool that reads structured options and returns text. */
export const defineGeneratorTool = (
  slug: string,
  work: (input: ToolRunInput) => string | Promise<string>,
  stage = "Calculated",
): ToolModule =>
  defineTool(
    slug,
    async (input) => ({ text: await work(input) }),
    stage,
  )

export const fail = (message: string): never => {
  throw new ToolExecutionError({ toolSlug: "tool", message })
}

export const optionString = (input: ToolRunInput, key: string, fallback = ""): string => {
  const value = input.options[key]
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return fallback
}

export const optionNumber = (input: ToolRunInput, key: string, fallback: number): number => {
  const raw = input.options[key]
  const value =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number.parseFloat(raw)
        : Number.NaN
  return Number.isFinite(value) ? value : fallback
}

export const optionBoolean = (input: ToolRunInput, key: string, fallback = false): boolean => {
  const raw = input.options[key]
  if (typeof raw === "boolean") return raw
  if (typeof raw === "string") return raw === "true" || raw === "on" || raw === "1"
  return fallback
}

export const requireText = (input: ToolRunInput, message = "Paste some text first."): string => {
  if (input.text.trim().length === 0) return fail(message)
  return input.text
}

export const requireFile = (input: ToolRunInput, message = "Choose a file first."): File => {
  const file = input.files[0]
  if (file === undefined) return fail(message)
  return file
}

export const requireFiles = (input: ToolRunInput, message = "Choose at least one file."): ReadonlyArray<File> => {
  if (input.files.length === 0) return fail(message)
  return input.files
}

export const fileExtension = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index).toLowerCase()
}

export const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

export const withSuffix = (name: string, suffix: string, extension: string): string =>
  `${baseName(name)}${suffix}.${extension}`

export const readFileText = (file: File): Promise<string> => file.text()

export const readFileBytes = async (file: File): Promise<Uint8Array> =>
  new Uint8Array(await file.arrayBuffer())

export const makeFile = (name: string, type: string, parts: ReadonlyArray<BlobPart>): File =>
  new File([...parts], name, { type })

export const textFile = (name: string, text: string, type = "text/plain"): File =>
  makeFile(name, type, [text])

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${round(bytes / 1024, 1)} KB`
  return `${round(bytes / (1024 * 1024), 2)} MB`
}

export const formatNumber = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits === 0 ? 0 : undefined,
  }).format(value)

export const currency = (value: number): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value)

export const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

export const sha256Hex = async (data: BufferSource): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", data)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

export const base64FromBytes = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export const bytesFromBase64 = (value: string): Uint8Array => {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

export const slugify = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
