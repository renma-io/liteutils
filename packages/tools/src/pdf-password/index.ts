import { B, defineJob, type JobContext, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  PdfInputError,
  abortIfNeeded,
  formatBytes,
  pdfFile,
  requirePdfFile,
} from "../_shared/pdf.ts"
import {
  PdfSecurityError,
  browserEngine,
  runSecurityOperation,
  type PdfEngine,
  type SecurityPermissions,
  type SecurityResult,
} from "../_shared/pdfSecurity.ts"

type PdfPasswordValues = ValuesOf<typeof meta.fields>

const permissionSummary = (permissions: SecurityPermissions): string => {
  const allowed = [
    permissions.allowPrint ? "print" : null,
    permissions.allowModify ? "edit" : null,
    permissions.allowExtract ? "copy" : null,
  ].filter((item): item is string => item !== null)
  return allowed.length === 0 ? "None" : allowed.join(" · ")
}

const summaryText = (result: SecurityResult): string => {
  switch (result.mode) {
    case "protect":
      return `Protected ${result.inputName} with AES-256 encryption and saved it as ${result.name}.`
    case "unlock":
      return `Removed the password from ${result.inputName} and saved ${result.name}. Digital signatures are invalidated.`
    case "change":
      return `Changed the passwords and permissions on ${result.inputName} and saved ${result.name}. Digital signatures are invalidated.`
    case "restrict":
      return `Restricted ${result.inputName} and saved ${result.name}. Anyone can open it without a password; permissions are advisory, not DRM.`
  }
}

const warningFor = (result: SecurityResult): { readonly title: string; readonly body: string } => {
  switch (result.mode) {
    case "protect":
      return {
        title: "Keep the owner password safe",
        body: "Liteutils does not store or transmit either password, and it cannot recover a lost owner password. Save the owner password somewhere safe before you share the file.",
      }
    case "unlock":
      return {
        title: "Digital signatures are invalidated",
        body: "Removing encryption rewrites the PDF. Any signature it carried no longer verifies; ask the signer for a new signature if you need one.",
      }
    case "change":
      return {
        title: "Keep the new owner password safe",
        body: "Liteutils does not store or transmit the passwords, and it cannot recover a lost owner password. Signatures in the original are invalidated by the rewrite.",
      }
    case "restrict":
      return {
        title: "Permissions are advisory, not DRM",
        body: "Anyone can open this file without a password because the user password is empty. Print, copy and edit flags are honoured by many readers, but they cannot stop a screenshot or a determined person.",
      }
  }
}

const stats = (result: SecurityResult): ReadonlyArray<readonly [string, string]> => {
  if (result.mode === "unlock") {
    return [
      ["Encryption", "Removed"],
      ["Output size", formatBytes(result.size)],
    ]
  }
  return [
    ["Encryption", result.mode === "protect" ? "AES-256" : "AES-256 (rewritten)"],
    ["Permissions", permissionSummary(result.permissions)],
    ["Output size", formatBytes(result.size)],
  ]
}

/** The public blocks for a successful run, exported for the result tests. */
export const finish = (result: SecurityResult): Result => {
  const warning = warningFor(result)
  return {
    blocks: [
      B.file(result.name, "application/pdf", pdfFile(result.name, result.bytes)),
      B.stats(stats(result)),
      B.notice("warn", warning.title, warning.body),
    ],
    primaryText: `${summaryText(result)} ${formatBytes(result.size)}.`,
  }
}

/** The public blocks for an expected input problem. */
export const failure = (error: PdfSecurityError): Result => ({
  blocks: [B.notice("error", error.title, error.message)],
  primaryText: `${error.title}. ${error.message}`,
})

/**
 * The job body with an injectable engine. The worker entry passes the real
 * browser engine; the tests pass the same QPDF build through Node.
 */
export const runPdfPasswordJob = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: PdfPasswordValues
  },
  ctx: JobContext,
  engine: PdfEngine,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) {
    return failure(
      new PdfSecurityError("file", "Choose a PDF", "Stage the PDF this task should process."),
    )
  }
  try {
    requirePdfFile(file)
    abortIfNeeded(ctx.signal)
    ctx.progress(5, "Reading PDF")
    const bytes = new Uint8Array(await file.arrayBuffer())
    ctx.progress(15, "Checking the PDF")
    const result = await runSecurityOperation(
      {
        bytes,
        fileName: file.name,
        values: input.values,
        signal: ctx.signal,
      },
      engine,
    )
    ctx.progress(100, "Done")
    return finish(result)
  } catch (cause) {
    if (ctx.signal.aborted) {
      throw new DOMException("The job was cancelled.", "AbortError")
    }
    if (cause instanceof PdfSecurityError) return failure(cause)
    if (cause instanceof PdfInputError) {
      return failure(new PdfSecurityError("file", "Choose a PDF", cause.message))
    }
    throw cause
  }
}

export default defineJob(meta, {
  runsIn: "worker",
  run: async (input, ctx): Promise<Result> => {
    try {
      return await runPdfPasswordJob(input, ctx, await browserEngine())
    } catch (cause) {
      if (ctx.signal.aborted) {
        throw new DOMException("The job was cancelled.", "AbortError")
      }
      if (cause instanceof PdfSecurityError) return failure(cause)
      throw cause
    }
  },
})
