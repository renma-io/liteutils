import { describe, expect, it } from "vitest"
import type { Result } from "@liteutils/toolkit"
import type { FileAccept } from "@liteutils/toolkit"
import {
  acceptLabel,
  canRunLive,
  dropHeading,
  fileTypeLabel,
  formatBytes,
  isRunStatus,
  jobStatus,
  matchesJobFile,
  mimeForName,
  outputBytes,
  outputFileCount,
  runLabel,
  runManyLabel,
  uniqueZipNames,
  zipNameFor,
  LIVE_JOB_MAX_BYTES,
} from "./jobHostModel.ts"

const pdfAccepts: FileAccept = {
  tokens: ["pdf"],
  mimes: ["application/pdf"],
  extensions: [".pdf"],
  multiple: true,
  min: 1,
  max: 20,
}

const mixedAccepts: FileAccept = {
  tokens: ["image", "pdf"],
  mimes: ["image/*"],
  extensions: [".png", ".pdf"],
  multiple: true,
  min: 1,
}

const file = (name: string, size = 100): { name: string; size: number; lastModified: number } => ({
  name,
  size,
  lastModified: 1,
})

const resultWith = (blocks: Result["blocks"]): Result => ({ blocks })

const blob = (size: number): Blob => new Blob([new Uint8Array(size)])

describe("job host copy", () => {
  it("labels the accepted types from tokens, extensions or mimes", () => {
    expect(acceptLabel(pdfAccepts)).toBe("PDFs")
    expect(acceptLabel(mixedAccepts)).toBe("images or PDFs")
    expect(acceptLabel({ tokens: [], mimes: [], extensions: [], multiple: true, min: 1 })).toBe(
      "files",
    )
    expect(
      acceptLabel({
        tokens: [],
        mimes: [],
        extensions: [".DOCX", ".odt"],
        multiple: true,
        min: 1,
      }),
    ).toBe("DOCX or ODT")
  })

  it("builds the drop heading and the accept line", () => {
    expect(dropHeading("Merge", pdfAccepts)).toBe("Drop PDFs to merge")
    expect(fileTypeLabel(pdfAccepts)).toBe("Accepts .pdf")
    expect(
      fileTypeLabel({
        tokens: ["pdf"],
        mimes: ["application/pdf"],
        extensions: [],
        multiple: true,
        min: 1,
      }),
    ).toBe("Accepts application/pdf")
    expect(fileTypeLabel({ tokens: [], mimes: [], extensions: [], multiple: true, min: 1 })).toBe(
      "Any file type",
    )
  })

  it("formats bytes at each unit boundary", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(900)).toBe("900 B")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB")
    expect(formatBytes(-1)).toBe("0 B")
    expect(formatBytes(Number.NaN)).toBe("0 B")
  })
})

describe("matching picked files", () => {
  it("accepts a matching extension even when the browser did not set a MIME type", () => {
    expect(matchesJobFile(pdfAccepts, { name: "Report.PDF", mime: "" })).toBe(true)
    expect(matchesJobFile(mixedAccepts, { name: "photo.PNG" })).toBe(true)
  })

  it("accepts MIME patterns and rejects mismatches", () => {
    expect(matchesJobFile(mixedAccepts, { name: "clip", mime: "image/webp; charset=binary" })).toBe(
      true,
    )
    expect(matchesJobFile(pdfAccepts, { name: "notes.txt", mime: "text/plain" })).toBe(false)
    expect(matchesJobFile(pdfAccepts, { name: "pdf" })).toBe(false)
  })

  it("accepts everything when the job declares no constraints", () => {
    const accepts: FileAccept = { tokens: [], mimes: [], extensions: [], multiple: true, min: 1 }
    expect(matchesJobFile(accepts, { name: "anything.bin", mime: "application/x-thing" })).toBe(
      true,
    )
  })

  it("derives a useful MIME type from an extension", () => {
    expect(mimeForName("a.pdf")).toBe("application/pdf")
    expect(mimeForName("a.JPEG")).toBe("image/jpeg")
    expect(mimeForName("a.unknown")).toBe("")
  })
})

describe("run state", () => {
  const base = {
    stage: "",
    progress: 0,
    files: [],
    resultBytes: 0,
    accepts: pdfAccepts,
    primaryAction: "Merge",
    error: null,
  }

  it("invites a first file on an empty page", () => {
    const status = jobStatus({ ...base, status: "idle" })
    expect(status).toEqual({ label: "Add PDFs to merge", tone: "idle" })
  })

  it("summarises staged files, pages and bytes", () => {
    const status = jobStatus({
      ...base,
      status: "idle",
      files: [
        {
          name: "a.pdf",
          size: 1024,
          facts: [
            { label: "Pages", value: "3" },
            { label: "Page size", value: "612 x 792" },
          ],
        },
        { name: "b.pdf", size: 1024, facts: [{ label: "Pages", value: "4" }] },
      ],
    })
    expect(status.label).toBe("2 files · 7 pages · 2.0 KB")
    expect(status.tone).toBe("done")
  })

  it("reports progress, failure, cancellation and completion", () => {
    expect(jobStatus({ ...base, status: "processing", stage: "Merging", progress: 42.4 })).toEqual({
      label: "Merging… 42%",
      tone: "run",
    })
    expect(jobStatus({ ...base, status: "failed", error: "Broken input" })).toEqual({
      label: "Failed · Broken input",
      tone: "warn",
    })
    expect(jobStatus({ ...base, status: "cancelled" })).toEqual({
      label: "Cancelled · the files are still here",
      tone: "warn",
    })
    expect(
      jobStatus({
        ...base,
        status: "completed",
        resultBytes: 2048,
        resultFiles: [
          { name: "merged.pdf", size: 1500 },
          { name: "summary.txt", size: 548 },
        ],
      }),
    ).toEqual({ label: "Done · merged.pdf +1 · 2.0 KB", tone: "done" })
  })

  it("labels the primary action for every settled state", () => {
    expect(runLabel("idle", "Merge")).toBe("Merge")
    expect(runLabel("preparingEngine", "Merge")).toBe("Merge…")
    expect(runLabel("processing", "Merge")).toBe("Merge…")
    expect(runLabel("failed", "Merge")).toBe("Retry")
    expect(runLabel("completed", "Merge")).toBe("Run again")

    const images = {
      tokens: ["image"],
      mimes: ["image/*"],
      extensions: [".png"],
      multiple: false,
      min: 1,
    } as const
    expect(runManyLabel("Compress", images, 12)).toBe("Compress 12 images")
    expect(runManyLabel("Wipe metadata", images, 2)).toBe("Wipe metadata · 2 images")
    expect(isRunStatus("processing")).toBe(true)
    expect(isRunStatus("preparingEngine")).toBe(true)
    expect(isRunStatus("idle")).toBe(false)
    expect(isRunStatus("completed")).toBe(false)
  })

  it("only re-runs live inputs under the byte cap", () => {
    expect(canRunLive([file("a.pdf", LIVE_JOB_MAX_BYTES)], true)).toBe(true)
    expect(canRunLive([file("a.pdf", LIVE_JOB_MAX_BYTES + 1)], true)).toBe(false)
    expect(canRunLive([file("a.pdf", 10)], false)).toBe(false)
  })
})

describe("outputs", () => {
  it("counts file blocks and their bytes", () => {
    const result = resultWith([
      { kind: "file", name: "a.pdf", mime: "application/pdf", data: blob(10) },
      { kind: "code", language: "text", code: "ignored" },
      { kind: "file", name: "b.txt", mime: "text/plain", data: blob(5) },
    ])
    expect(outputFileCount(result)).toBe(2)
    expect(outputBytes(result)).toBe(15)
    expect(outputFileCount(undefined)).toBe(0)
    expect(outputBytes(undefined)).toBe(0)
  })

  it("names a ZIP after the first output and sanitises the stem", () => {
    const result = resultWith([
      { kind: "file", name: "final/merge.pdf", mime: "application/pdf", data: blob(1) },
    ])
    expect(zipNameFor(result, "fallback")).toBe("final-merge.zip")
    expect(zipNameFor(undefined, "fallback")).toBe("fallback.zip")
  })

  it("makes duplicate ZIP entry names unique without losing extensions", () => {
    expect(uniqueZipNames(["a.pdf", "a.pdf", "a.pdf", "b.txt", ".hidden", ""])).toEqual([
      "a.pdf",
      "a-2.pdf",
      "a-3.pdf",
      "b.txt",
      "hidden",
      "file",
    ])
  })
})
