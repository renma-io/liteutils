import {
  B,
  defineJob,
  type Block,
  type JobContext,
  type Result,
  type ValuesOf,
} from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  PdfInputError,
  abortIfNeeded,
  formatBytes,
  pdfFile,
  requirePdfFile,
  uniqueName,
} from "../_shared/pdf.ts"
import {
  PdfSecurityError,
  browserEngine,
  runSecurityOperation,
  validateValues,
  type PdfEngine,
  type SecurityMode,
  type SecurityPermissions,
  type SecurityResult,
} from "../_shared/pdfSecurity.ts"

type PdfPasswordValues = ValuesOf<typeof meta.fields>

const MAX_BATCH_FILES = meta.accepts.max ?? 50
/** Keep one multi-file run bounded: the worker holds every output in memory. */
const MAX_BATCH_BYTES = 200 * 1024 * 1024

const MODE_VERB: Readonly<Record<SecurityMode, string>> = {
  protect: "Protecting",
  unlock: "Unlocking",
  change: "Changing",
  restrict: "Restricting",
}

const MODE_DONE: Readonly<Record<SecurityMode, string>> = {
  protect: "Protected",
  unlock: "Unlocked",
  change: "Changed",
  restrict: "Restricted",
}

const MODE_FAILURE_TITLE: Readonly<Record<SecurityMode, string>> = {
  protect: "No PDFs could be protected",
  unlock: "Nothing was unlocked",
  change: "No PDFs could be changed",
  restrict: "No PDFs could be restricted",
}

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

const warningForMode = (mode: SecurityMode): { readonly title: string; readonly body: string } => {
  switch (mode) {
    case "protect":
      return {
        title: "Keep the owner password safe",
        body: "Liteutils does not store or transmit either password, and it cannot recover a lost owner password. Save the owner password somewhere safe before you share the files.",
      }
    case "unlock":
      return {
        title: "Digital signatures are invalidated",
        body: "Removing encryption rewrites the PDF. Any signature it carried no longer verifies; ask the signer for a new signature if you need one. The unlocked copies are no longer protected at rest.",
      }
    case "change":
      return {
        title: "Keep the new owner password safe",
        body: "Liteutils does not store or transmit the passwords, and it cannot recover a lost owner password. Signatures in the originals are invalidated by the rewrite.",
      }
    case "restrict":
      return {
        title: "Permissions are advisory, not DRM",
        body: "Anyone can open these files without a password because the user password is empty. Print, copy and edit flags are honoured by many readers, but they cannot stop a screenshot or a determined person.",
      }
  }
}

const warningFor = (result: SecurityResult): { readonly title: string; readonly body: string } =>
  warningForMode(result.mode)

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

/** The public blocks for a successful single-file run, exported for the result tests. */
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

interface BatchFailure {
  readonly title: string
  readonly message: string
}

type BatchOutcome =
  | {
      readonly type: "success"
      readonly inputName: string
      readonly result: SecurityResult
    }
  | {
      readonly type: "failure"
      readonly inputName: string
      readonly failure: BatchFailure
    }

const finishBatch = (
  outcomes: ReadonlyArray<BatchOutcome>,
  total: number,
  mode: SecurityMode,
): Result => {
  const successes = outcomes.flatMap((outcome) => (outcome.type === "success" ? [outcome] : []))
  const failures = outcomes.flatMap((outcome) => (outcome.type === "failure" ? [outcome] : []))
  const first = successes[0]
  if (first === undefined) {
    const body = [
      `None of the ${total} PDFs could be processed.`,
      "",
      ...failures.map(
        (outcome) => `- ${outcome.inputName}: ${outcome.failure.title}. ${outcome.failure.message}`,
      ),
      "",
      "Nothing was downloaded. Check the password or settings, or run the files in smaller groups.",
    ].join("\n")
    return {
      blocks: [B.notice("error", MODE_FAILURE_TITLE[mode], body)],
      primaryText: body,
    }
  }

  const outputBytes = successes.reduce((sum, outcome) => sum + outcome.result.size, 0)
  const cards = successes.map((outcome) =>
    B.file(
      outcome.result.name,
      "application/pdf",
      pdfFile(outcome.result.name, outcome.result.bytes),
    ),
  )
  const statsItems: Array<readonly [string, string]> = [
    ["Processed", `${successes.length} of ${total}`],
    ["Output size", formatBytes(outputBytes)],
    [
      "Encryption",
      mode === "unlock" ? "Removed" : mode === "protect" ? "AES-256" : "AES-256 (rewritten)",
    ],
  ]
  if (mode !== "unlock") {
    statsItems.push(["Permissions", permissionSummary(first.result.permissions)])
  }
  const rows = outcomes.map((outcome) =>
    outcome.type === "success"
      ? [outcome.inputName, outcome.result.name, formatBytes(outcome.result.size), MODE_DONE[mode]]
      : [outcome.inputName, "—", "—", outcome.failure.title],
  )
  const warning = warningForMode(mode)
  const blocks: Array<Block> = [
    ...cards,
    B.stats(statsItems),
    B.table(["Input", "Output", "Size", "Status"], rows),
    B.notice("warn", warning.title, warning.body),
  ]
  if (failures.length > 0) {
    blocks.push(
      B.notice(
        "warn",
        `${failures.length} ${failures.length === 1 ? "file was" : "files were"} skipped`,
        failures
          .map(
            (outcome) =>
              `- ${outcome.inputName}: ${outcome.failure.title}. ${outcome.failure.message}`,
          )
          .join("\n"),
      ),
    )
  }

  const lines = [
    `${MODE_DONE[mode]} ${successes.length} of ${total} PDFs. ${formatBytes(outputBytes)} written.`,
    "",
    ...outcomes.map((outcome) =>
      outcome.type === "success"
        ? `${outcome.inputName} → ${outcome.result.name} · ${formatBytes(outcome.result.size)}`
        : `${outcome.inputName} — skipped: ${outcome.failure.title}. ${outcome.failure.message}`,
    ),
    "",
    "Nothing was uploaded. The passwords were not saved.",
  ]
  return { blocks, primaryText: lines.join("\n") }
}

const runSingle = async (
  file: File,
  values: PdfPasswordValues,
  ctx: JobContext,
  engine: PdfEngine,
): Promise<Result> => {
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
        values,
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

/**
 * The job body with an injectable engine. The worker entry passes the real
 * browser engine; the tests pass the same QPDF build through Node.
 *
 * One file keeps the original result shape. Several files share one password
 * set and run sequentially in this worker; each outcome is isolated so one bad
 * statement does not stop the rest. The passwords never leave this run.
 */
export const runPdfPasswordJob = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: PdfPasswordValues
  },
  ctx: JobContext,
  engine: PdfEngine,
): Promise<Result> => {
  if (input.files.length === 0) {
    return failure(
      new PdfSecurityError("file", "Choose a PDF", "Stage the PDF this task should process."),
    )
  }
  if (input.files.length === 1) {
    const [file] = input.files
    if (file === undefined) {
      return failure(
        new PdfSecurityError("file", "Choose a PDF", "Stage the PDF this task should process."),
      )
    }
    return runSingle(file, input.values, ctx, engine)
  }

  const totalInput = input.files.reduce((sum, file) => sum + file.size, 0)
  if (input.files.length > MAX_BATCH_FILES || totalInput > MAX_BATCH_BYTES) {
    return failure(
      new PdfSecurityError(
        null,
        "This run is too large",
        `Add at most ${MAX_BATCH_FILES} PDFs and ${formatBytes(MAX_BATCH_BYTES)} at a time. Split the files into smaller groups and try again.`,
      ),
    )
  }

  try {
    validateValues(input.values)
  } catch (cause) {
    if (cause instanceof PdfSecurityError) return failure(cause)
    throw cause
  }

  const mode = input.values.mode
  // A custom output name cannot describe several files; automatic suffixes
  // plus uniqueName keep the mapping predictable.
  const values = { ...input.values, outputName: "" }
  const used = new Set<string>()
  const outcomes: Array<BatchOutcome> = []

  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(ctx.signal)
    ctx.progress(
      5 + Math.round((index / input.files.length) * 85),
      `${MODE_VERB[mode]} ${index + 1} of ${input.files.length} · ${file.name}`,
    )
    try {
      requirePdfFile(file)
      abortIfNeeded(ctx.signal)
      const bytes = new Uint8Array(await file.arrayBuffer())
      const result = await runSecurityOperation(
        {
          bytes,
          fileName: file.name,
          values,
          signal: ctx.signal,
        },
        engine,
      )
      const name = uniqueName(result.name, used, "pdf")
      outcomes.push({
        type: "success",
        inputName: file.name,
        result: name === result.name ? result : { ...result, name },
      })
    } catch (cause) {
      if (ctx.signal.aborted) {
        throw new DOMException("The job was cancelled.", "AbortError")
      }
      if (cause instanceof PdfSecurityError) {
        outcomes.push({
          type: "failure",
          inputName: file.name,
          failure: { title: cause.title, message: cause.message },
        })
        continue
      }
      if (cause instanceof PdfInputError) {
        outcomes.push({
          type: "failure",
          inputName: file.name,
          failure: { title: "This file could not be read", message: cause.message },
        })
        continue
      }
      throw cause
    }
  }

  abortIfNeeded(ctx.signal)
  ctx.progress(100, "Done")
  return finishBatch(outcomes, input.files.length, mode)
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
