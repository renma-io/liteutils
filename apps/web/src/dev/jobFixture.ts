import { B, F, defineJob, defineMeta, type Result } from "@liteutils/toolkit"
import type { CatalogTool } from "@liteutils/tools-catalog"

/**
 * A development fixture for the JobHost. It deliberately lives outside
 * `packages/tools`: the catalog generator must not publish a fake tool. The
 * dev route gives the same host a real definition, real PDFs, progress,
 * cancellation, a one-shot failure and a multi-file result.
 */
const meta = defineMeta({
  id: "dev-job",
  kind: "job",
  icon: "merge",
  fields: {
    mode: F.choice("Run mode", "quick", [
      ["quick", "Merge"],
      ["slow", "Stay busy"],
      ["fail-once", "Fail once"],
    ]),
    outputName: F.text("Output name", "fixture-merged.pdf", {
      hint: "The PDF written by the fixture job.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
    max: 20,
  },
  sample: "pdf",
  primaryAction: "Merge",
  live: true,
  produces: { type: "files", tokens: ["pdf"], arity: "many" },
  presets: [
    {
      slug: "dev-job",
      name: "Fixture Merge",
      description: "A development fixture for the JobHost, with real PDF merging.",
      category: "pdf",
      keywords: ["fixture", "pdf", "merge"],
      featured: false,
      copy: {
        example: "sample.pdf + sample.pdf → fixture-merged.pdf",
        faq: [{ q: "Is this a real tool?", a: "No. It only exists under vite dev." }],
      },
    },
  ],
})

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

const abortIfNeeded = (signal: AbortSignal): void => {
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
}

const mergedPdf = async (files: ReadonlyArray<File>, name: string): Promise<File> => {
  const { PDFDocument } = await import("pdf-lib")
  const document = await PDFDocument.create()
  for (const file of files) {
    const source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
    const pages = await document.copyPages(source, source.getPageIndices())
    for (const page of pages) document.addPage(page)
  }
  const bytes = await document.save()
  return new File([new Uint8Array(bytes)], name, { type: "application/pdf" })
}

let failedOnce = false

export const devJobDefinition = defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => {
    try {
      const { PDFDocument } = await import("pdf-lib")
      const document = await PDFDocument.load(await file.arrayBuffer(), {
        ignoreEncryption: true,
      })
      return [{ label: "Pages", value: String(document.getPageCount()) }]
    } catch {
      return [{ label: "Pages", value: "unreadable" }]
    }
  },
  run: async (input, ctx): Promise<Result> => {
    ctx.progress(5, "Reading PDFs")
    abortIfNeeded(ctx.signal)

    if (input.values.mode === "slow") {
      for (let step = 1; step <= 20; step += 1) {
        await wait(250)
        abortIfNeeded(ctx.signal)
        ctx.progress(5 + step * 4, `Reading page ${step}`)
      }
    }

    if (input.values.mode === "fail-once" && !failedOnce) {
      failedOnce = true
      throw new Error("This fixture failed on purpose. Retry succeeds.")
    }

    ctx.progress(60, "Merging PDFs")
    abortIfNeeded(ctx.signal)
    const outputName =
      input.values.outputName.trim().length === 0 ? "fixture-merged.pdf" : input.values.outputName
    const merged = await mergedPdf(input.files, outputName)
    ctx.progress(95, "Writing files")
    abortIfNeeded(ctx.signal)
    const summary = new File(
      [
        `Merged ${input.files.length} PDF${input.files.length === 1 ? "" : "s"} into ${outputName}.\n`,
      ],
      "summary.txt",
      { type: "text/plain" },
    )
    const result: Result = {
      primaryText: `Merged ${input.files.length} PDF${input.files.length === 1 ? "" : "s"}.`,
      blocks: [
        B.file(outputName, "application/pdf", merged),
        B.file("summary.txt", "text/plain", summary),
      ],
    }
    ctx.progress(100, "Done")
    return result
  },
})

export const devJobTool: CatalogTool = {
  slug: "dev-job",
  name: "Fixture Merge",
  description: "A development-only job for exercising the JobHost.",
  category: "pdf",
  alsoIn: [],
  keywords: ["fixture", "pdf", "merge"],
  icon: "merge",
  kind: "job",
  impl: "dev-job",
  accepts: ["pdf"],
  acceptsMin: 1,
  featured: false,
  io: {
    in: { type: "files", tokens: ["pdf"], arity: "many" },
    out: { type: "files", tokens: ["pdf"], arity: "many" },
  },
  example: "fixture.pdf + fixture.pdf → fixture-merged.pdf",
  faq: { question: "Is this a real tool?", answer: "No. It only exists under vite dev." },
  exampleInput: { outputName: "fixture-merged.pdf" },
  primaryCategory: "paperwork",
  categories: ["paperwork"],
  acceptMimes: ["application/pdf"],
  acceptExtensions: [".pdf"],
  sample: "pdf",
  engineId: "native",
  archetype: "file-pipeline",
  inputMode: "files",
  fields: [],
  capabilities: ["local-only"],
  seoTitle: "Fixture Merge — Liteutils",
  seoDescription: "A development-only JobHost fixture.",
  relatedSlugs: [],
}
