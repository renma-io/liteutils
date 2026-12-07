import { B, defineJob, type Block, type Result } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  baseName,
  catchPdfInput,
  formatBytes,
  inspectPdfPages,
  loadPdf,
  pdfInputError,
  requirePdfFile,
} from "../_shared/pdf.ts"
import {
  pdfEmbeddedFiles,
  pdfExtensionForMime,
  pdfMimeTypeFor,
  pdfStreamBytes,
} from "../_shared/pdfAnalysis.ts"
import { messageOf } from "../_shared/input.ts"
import { sanitizeFileName, sanitizeZipPath, uniqueZipPath, zipBytes } from "../_shared/zip.ts"
import { meta } from "./meta.ts"

interface ExtractedAttachment {
  readonly path: string
  readonly name: string
  readonly mimeType: string
  readonly bytes: Uint8Array
  readonly description: string | undefined
}

interface ExtractedScan {
  readonly total: number
  readonly attachments: ReadonlyArray<ExtractedAttachment>
  readonly failures: ReadonlyArray<string>
}

const safePath = (raw: string, mimeType: string): string => {
  const extension = pdfExtensionForMime(mimeType)
  const fallback = `attachment${extension}`
  const path = sanitizeZipPath(raw, fallback)
  return path
    .split("/")
    .map((segment) => sanitizeFileName(segment, "attachment"))
    .join("/")
}

const directName = (path: string): string => {
  const parts = path.split("/")
  return parts[parts.length - 1] ?? "attachment"
}

const zipNameFor = (file: File): string =>
  `${sanitizeFileName(baseName(file.name), "pdf")}-attachments.zip`

const fileBlock = (name: string, mime: string, bytes: Uint8Array, caption: string): Block =>
  B.file(name, mime, new File([Uint8Array.from(bytes)], name, { type: mime }), { caption })

const extractAttachments = async (
  file: File,
  ctx: { readonly progress: (pct: number, stage: string) => void; readonly signal: AbortSignal },
): Promise<{ readonly scan: ExtractedScan } | Result> => {
  const document = await loadPdf(file)
  abortIfNeeded(ctx.signal)
  let embedded
  try {
    embedded = pdfEmbeddedFiles(document)
  } catch (cause) {
    return {
      blocks: [
        B.notice(
          "error",
          "Could not read embedded attachments",
          `The EmbeddedFiles name tree is malformed. ${messageOf(cause)}`,
        ),
      ],
      primaryText: `PDF Attachment Extractor · ${file.name}\nThe EmbeddedFiles name tree could not be read.`,
    }
  }
  const attachments: Array<ExtractedAttachment> = []
  const failures: Array<string> = [...embedded.issues]
  const total = embedded.files.length + embedded.issues.length
  for (const [index, attachment] of embedded.files.entries()) {
    abortIfNeeded(ctx.signal)
    ctx.progress(
      35 + Math.round(((index + 1) / Math.max(1, total)) * 50),
      `Reading ${attachment.name}`,
    )
    const mimeType = pdfMimeTypeFor(attachment.mimeType, attachment.name)
    try {
      const bytes = pdfStreamBytes(attachment.stream)
      attachments.push({
        path: safePath(attachment.name, mimeType),
        name: attachment.name,
        mimeType,
        bytes,
        description: attachment.description,
      })
    } catch (cause) {
      failures.push(
        `${attachment.name}: ${messageOf(cause)} — the embedded file stream could not be decoded.`,
      )
    }
  }
  const used = new Set<string>()
  const unique = attachments.map((attachment) => ({
    ...attachment,
    path: uniqueZipPath(attachment.path, used),
  }))
  return {
    scan: { total, attachments: unique, failures },
  }
}

const noAttachmentsResult = (
  file: File,
  failures: ReadonlyArray<string>,
): Result => {
  const text = [
    `PDF Attachment Extractor · ${file.name}`,
    failures.length === 0
      ? "No embedded attachments were found."
      : "No readable embedded attachments were found.",
    ...(failures.length === 0
      ? ["This PDF has no files in its EmbeddedFiles name tree."]
      : failures.map((failure) => `Note: ${failure}`)),
  ].join("\n")
  return {
    blocks: [
      B.notice(
        failures.length === 0 ? "info" : "warn",
        failures.length === 0 ? "No embedded attachments" : "No readable embedded attachments",
        failures.length === 0
          ? "This PDF has no files in its EmbeddedFiles name tree. Use a PDF portfolio or a document with attached files."
          : failures.join("\n"),
      ),
    ],
    primaryText: text,
  }
}

const failedResult = (
  file: File,
  total: number,
  failures: ReadonlyArray<string>,
): Result => {
  const body = failures.length === 0 ? "The embedded file streams could not be decoded." : failures.join("\n")
  return {
    blocks: [B.notice("error", "No attachments could be extracted", body)],
    primaryText: [
      `PDF Attachment Extractor · ${file.name}`,
      `Embedded files: ${total}`,
      "No attachments could be extracted.",
      ...failures.map((failure) => `Note: ${failure}`),
    ].join("\n"),
  }
}

const attachmentResult = async (
  file: File,
  scan: ExtractedScan,
): Promise<Result> => {
  const { attachments, failures, total } = scan
  const blocks: Array<Block> = []
  const text: Array<string> = [`PDF Attachment Extractor · ${file.name}`]
  const rows: Array<ReadonlyArray<string>> = []
  const [first] = attachments
  if (first === undefined) return failedResult(file, total, failures)

  if (attachments.length === 1) {
    const name = directName(first.path)
    blocks.push(
      fileBlock(
        name,
        first.mimeType,
        first.bytes,
        `${first.mimeType} · ${formatBytes(first.bytes.byteLength)}`,
      ),
    )
    text.push(
      `Extracted 1 of ${total} attachment${total === 1 ? "" : "s"}: ${name} · ${first.mimeType} · ${formatBytes(first.bytes.byteLength)}`,
    )
    rows.push([first.path, first.mimeType, formatBytes(first.bytes.byteLength), "Downloaded"])
  } else {
    let zip: Uint8Array
    try {
      zip = await zipBytes(
        attachments.map((attachment) => ({ name: attachment.path, bytes: attachment.bytes })),
      )
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Could not build the attachment ZIP",
            `The extracted files could not be archived. ${messageOf(cause)}`,
          ),
        ],
        primaryText: `PDF Attachment Extractor · ${file.name}\nThe attachment ZIP could not be built.`,
      }
    }
    const name = zipNameFor(file)
    blocks.push(
      fileBlock(
        name,
        "application/zip",
        zip,
        `${attachments.length} attachments · ${formatBytes(zip.byteLength)}`,
      ),
    )
    text.push(
      `Extracted ${attachments.length} of ${total} attachments.`,
      `ZIP: ${name} (${formatBytes(zip.byteLength)})`,
    )
    for (const attachment of attachments) {
      rows.push([
        attachment.path,
        attachment.mimeType,
        formatBytes(attachment.bytes.byteLength),
        "In ZIP",
      ])
    }
  }

  for (const attachment of attachments) {
    text.push(
      `${attachment.path} · ${attachment.mimeType} · ${formatBytes(attachment.bytes.byteLength)}${
        attachment.description === undefined ? "" : ` · ${attachment.description}`
      }`,
    )
  }
  if (failures.length > 0) {
    text.push("", "Skipped:", ...failures.map((failure) => `Note: ${failure}`))
  }

  blocks.push(
    B.stats([
      ["Embedded", String(total)],
      ["Extracted", String(attachments.length)],
      ["Skipped", String(failures.length)],
      ["Output", attachments.length === 1 ? "File" : "ZIP"],
      ["Size", formatBytes(attachments.reduce((sum, item) => sum + item.bytes.byteLength, 0))],
    ]),
    B.table(["File", "Type", "Size", "Status"], rows),
  )
  if (failures.length > 0) {
    blocks.push(
      B.notice(
        "warn",
        "Some attachments were skipped",
        failures.join("\n"),
      ),
    )
  }
  return { blocks, primaryText: text.join("\n") }
}

/**
 * Read-only low-level extraction in the pooled worker. The implementation is
 * deliberately separate from `pdf-structure`: this job produces files, while
 * the inspectors produce a text report, and a single output port cannot be
 * both.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not extract PDF attachments", async () => {
      const source = input.files[0] ?? pdfInputError("Stage a PDF to extract attachments from.")
      const file = requirePdfFile(source)
      abortIfNeeded(ctx.signal)
      ctx.progress(10, "Reading PDF")
      const extracted = await extractAttachments(file, ctx)
      if ("blocks" in extracted) return extracted
      abortIfNeeded(ctx.signal)
      if (extracted.scan.attachments.length === 0) {
        if (extracted.scan.total === 0) {
          return noAttachmentsResult(file, extracted.scan.failures)
        }
        return failedResult(file, extracted.scan.total, extracted.scan.failures)
      }
      ctx.progress(90, "Building result")
      const result = await attachmentResult(file, extracted.scan)
      ctx.progress(100, "Done")
      return result
    }),
})
