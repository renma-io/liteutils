import { B, defineJob, fmt, type Result } from "@liteutils/toolkit"
import { abortIfNeeded, FileInputError, fileInputError } from "../_shared/input.ts"
import { officeKindOf, officeTitle, readOfficeDocument } from "./ooxml.ts"
import { renderOfficePdf } from "./pdf.ts"
import { meta } from "./meta.ts"

const pdfName = (value: string, fallback: string): string => {
  const cleaned = value.trim().replace(/[/\\]+/gu, "-")
  const candidate = cleaned.length > 0 ? cleaned : fallback
  return /\.pdf$/iu.test(candidate) ? candidate : `${candidate}.pdf`
}

const conversion = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: {
      readonly pageSize: "a4" | "letter"
      readonly margin: number
      readonly fontSize: number
      readonly outputName: string
    }
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? fileInputError("Choose a Word or PowerPoint file to convert.")
  const kind =
    officeKindOf(file) ??
    fileInputError(
      `${file.name} is not a .docx or .pptx file. Save the document in a modern Office format first.`,
    )
  abortIfNeeded(signal)
  progress(8, `Reading ${file.name}`)
  const document = await readOfficeDocument(file)
  abortIfNeeded(signal)
  progress(55, "Laying out the text")
  const rendered = await renderOfficePdf(document.blocks, {
    pageSize: input.values.pageSize,
    margin: input.values.margin,
    fontSize: input.values.fontSize,
    title: officeTitle(file),
  })
  abortIfNeeded(signal)
  progress(90, "Writing the PDF")
  const name = pdfName(input.values.outputName, kind === "pptx" ? "slides.pdf" : "document.pdf")
  const output = new File([Uint8Array.from(rendered.bytes)], name, { type: "application/pdf" })
  progress(100, "Done")
  return {
    primaryText: [
      `Converted ${file.name} to ${name}.`,
      `${document.kind === "pptx" ? `${document.slides} slide${document.slides === 1 ? "" : "s"}` : `${document.words} words`} · ${rendered.pages} PDF page${rendered.pages === 1 ? "" : "s"} · ${input.values.pageSize === "letter" ? "US Letter" : "A4"} · ${input.values.fontSize} pt`,
      "This is a basic local text layout. Images, columns, table borders, headers, footers and exact Office formatting are not reproduced.",
    ].join("\n"),
    blocks: [
      B.file(name, "application/pdf", output),
      B.stats([
        ["Source", file.name],
        ["Type", document.kind === "pptx" ? "PowerPoint .pptx" : "Word .docx"],
        [
          "Content",
          document.kind === "pptx" ? `${document.slides} slides` : `${document.words} words`,
        ],
        ["Pages", String(rendered.pages)],
        [
          "Page",
          `${input.values.pageSize === "letter" ? "US Letter" : "A4"} · ${input.values.fontSize} pt`,
        ],
        ["Output", `${name} · ${fmt.bytes(output.size)}`],
      ]),
      B.notice(
        "info",
        "This is a reading copy, not a visual replica.",
        "The text, paragraph order and headings are preserved. Images, columns, table borders, colours, headers, footers, speaker notes and animations are not. Keep the original Office file when the design has to stay exact.",
      ),
    ],
  }
}

const catchOfficeInput = async (
  signal: AbortSignal,
  title: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work()
  } catch (cause) {
    if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
    if (cause instanceof FileInputError) {
      return { blocks: [B.notice("error", title, cause.message)] }
    }
    throw cause
  }
}

/** fflate and pdf-lib are both worker-safe; no DOM is used by this job. */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => {
    const kind = officeKindOf(file)
    return [
      {
        label: "Type",
        value: kind === "pptx" ? "PowerPoint .pptx" : kind === "docx" ? "Word .docx" : "Unknown",
      },
      { label: "Size", value: fmt.bytes(file.size) },
    ]
  },
  run: (input, ctx) =>
    catchOfficeInput(ctx.signal, "Could not convert this document", async () =>
      conversion(input, ctx.progress, ctx.signal),
    ),
})
