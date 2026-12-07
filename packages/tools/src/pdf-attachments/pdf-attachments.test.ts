import { describe, expect, it } from "vitest"
import { decodeValues, type Block, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib"
import { unzipSync } from "fflate"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/fileFixtures.ts"
import { textFile } from "../_shared/pdfFixtures.ts"

type AttachmentValues = ValuesOf<typeof meta.fields>

const values = (): AttachmentValues => {
  const decoded = decodeValues(meta.fields, {})
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>): Promise<Awaited<ReturnType<typeof definition.run>>> =>
  definition.run({ files, values: values(), presetSlug: "pdf-attachments" }, context())

const pdfFile = (bytes: Uint8Array, name = "bundle.pdf"): File =>
  new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })

const textBytes = (text: string): Uint8Array => new TextEncoder().encode(text)

const textOf = async (block: Block): Promise<string> => {
  if (block.kind !== "file") throw new Error("the block is not a file")
  return new TextDecoder().decode(new Uint8Array(await block.data.arrayBuffer()))
}

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>): Block => {
  const block = result.blocks.find((candidate) => candidate.kind === "file")
  if (block === undefined) throw new Error("the result has no file block")
  return block
}

interface AttachmentFixture {
  readonly name: string
  readonly bytes: Uint8Array
  readonly mimeType?: string
  readonly description?: string
}

const attachmentPdf = async (
  attachments: ReadonlyArray<AttachmentFixture>,
  name = "bundle.pdf",
): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([300, 400])
  for (const attachment of attachments) {
    await document.attach(attachment.bytes, attachment.name, {
      ...(attachment.mimeType === undefined ? {} : { mimeType: attachment.mimeType }),
      ...(attachment.description === undefined ? {} : { description: attachment.description }),
    })
  }
  return pdfFile(await document.save(), name)
}

const manualAttachmentPdf = async (options: {
  readonly name: string
  readonly bytes: Uint8Array
  readonly mimeType?: string
  readonly filter?: string
  readonly withEf?: boolean
  readonly kids?: boolean
  readonly key?: string
}): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([300, 400])
  const context = document.context
  const stream =
    options.filter === undefined
      ? context.flateStream(options.bytes, {
          Type: "EmbeddedFile",
          ...(options.mimeType === undefined ? {} : { Subtype: options.mimeType }),
        })
      : context.stream(options.bytes, {
          Type: "EmbeddedFile",
          Filter: options.filter,
          ...(options.mimeType === undefined ? {} : { Subtype: options.mimeType }),
        })
  const streamRef = context.register(stream)
  const spec = context.obj({
    Type: "Filespec",
    ...(options.key === undefined
      ? { F: PDFString.of(options.name), UF: PDFHexString.fromText(options.name) }
      : {}),
    ...(options.withEf === false ? {} : { EF: { F: streamRef } }),
  })
  const specRef = context.register(spec)
  const key = PDFHexString.fromText(options.key ?? options.name)
  const names = context.obj([key, specRef])
  const embedded = options.kids
    ? context.obj({ Kids: [context.register(context.obj({ Names: names }))] })
    : context.obj({ Names: names })
  document.catalog.set(PDFName.of("Names"), context.obj({ EmbeddedFiles: embedded }))
  return pdfFile(await document.save(), "manual.pdf")
}

const encryptedPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([200, 200])
  document.context.trailerInfo.Encrypt = document.context.obj({
    Filter: "Standard",
    V: 1,
    R: 2,
    O: "owner",
    U: "user",
    P: -4,
  })
  return pdfFile(await document.save(), "locked.pdf")
}

const zipContentOf = async (block: Block): Promise<Readonly<Record<string, string>>> => {
  if (block.kind !== "file") throw new Error("the block is not a file")
  const entries = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
  return Object.fromEntries(
    Object.entries(entries).map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]),
  )
}

describe("pdf-attachments", () => {
  it("declares a worker file job with one attachment preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.icon).toBe("archive")
    expect(meta.fields).toEqual({})
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["any", "zip"], arity: "one" })
    expect(meta.primaryAction).toBe("Extract")
    expect(meta.sample).toBe("pdf")
    expect(meta.presets).toHaveLength(1)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "pdf-attachments",
      name: "PDF Attachment Extractor",
      category: "pdf",
      alsoIn: [],
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.howTo?.length).toBeGreaterThanOrEqual(2)
    expect(preset?.copy.howTo?.length).toBeLessThanOrEqual(5)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("returns a single attachment directly with its name, MIME and bytes", async () => {
    const source = await attachmentPdf([
      {
        name: "notes/readme.txt",
        bytes: textBytes("Attachment from Liteutils.\n"),
        mimeType: "text/plain",
        description: "A note from the fixture",
      },
    ])
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block).toMatchObject({ kind: "file", name: "readme.txt", mime: "text/plain" })
    expect(await textOf(block)).toBe("Attachment from Liteutils.\n")
    expect(result.primaryText).toContain("PDF Attachment Extractor · bundle.pdf")
    expect(result.primaryText).toContain("Extracted 1 of 1 attachment: readme.txt")
    expect(result.primaryText).toContain("A note from the fixture")
    expect(result.blocks.some((candidate) => candidate.kind === "table")).toBe(true)
  })

  it("preserves a Unicode filename and infers the MIME type", async () => {
    const source = await attachmentPdf([
      { name: "résumé final.txt", bytes: textBytes("Unicode name\n") },
    ])
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block).toMatchObject({
      kind: "file",
      name: "résumé final.txt",
      mime: "text/plain",
    })
    expect(await textOf(block)).toBe("Unicode name\n")
  })

  it("uses a ZIP for several attachments and keeps their folders", async () => {
    const source = await attachmentPdf([
      {
        name: "notes/readme.txt",
        bytes: textBytes("Read me first.\n"),
        mimeType: "text/plain",
      },
      {
        name: "data/people.csv",
        bytes: textBytes("name,role\nAda,Engineer\n"),
        mimeType: "text/csv",
      },
    ])
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block).toMatchObject({
      kind: "file",
      name: "bundle-attachments.zip",
      mime: "application/zip",
    })
    expect(await zipContentOf(block)).toEqual({
      "notes/readme.txt": "Read me first.\n",
      "data/people.csv": "name,role\nAda,Engineer\n",
    })
    expect(result.primaryText).toContain("Extracted 2 of 2 attachments.")
    expect(result.primaryText).toContain("ZIP: bundle-attachments.zip")
  })

  it("sanitises traversal and duplicate names in the ZIP", async () => {
    const source = await attachmentPdf([
      { name: "../secret.txt", bytes: textBytes("escaped\n"), mimeType: "text/plain" },
      { name: "secret.txt", bytes: textBytes("second\n"), mimeType: "text/plain" },
      { name: "dir\\report.txt", bytes: textBytes("nested\n"), mimeType: "text/plain" },
    ])
    const result = await run([source])
    const content = await zipContentOf(fileBlockOf(result))
    expect(Object.keys(content).toSorted()).toEqual([
      "dir/report.txt",
      "secret-2.txt",
      "secret.txt",
    ])
    expect(content["secret.txt"]).toBe("escaped\n")
    expect(content["secret-2.txt"]).toBe("second\n")
  })

  it("walks a nested Kids name tree", async () => {
    const source = await manualAttachmentPdf({
      name: "nested.txt",
      bytes: textBytes("nested tree\n"),
      mimeType: "text/plain",
      kids: true,
    })
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block).toMatchObject({ kind: "file", name: "nested.txt" })
    expect(await textOf(block)).toBe("nested tree\n")
  })

  it("uses the name-tree key when the file specification has no name", async () => {
    const source = await manualAttachmentPdf({
      name: "ignored.txt",
      key: "fallback.txt",
      bytes: textBytes("key fallback\n"),
      mimeType: "text/plain",
    })
    const result = await run([source])
    expect(fileBlockOf(result)).toMatchObject({ kind: "file", name: "fallback.txt" })
  })

  it("keeps a good attachment and warns about one without an EF stream", async () => {
    const document = await PDFDocument.create()
    document.addPage([300, 400])
    const context = document.context
    const goodStream = context.register(
      context.flateStream(textBytes("good\n"), {
        Type: "EmbeddedFile",
        Subtype: "text/plain",
      }),
    )
    const good = context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of("good.txt"),
        UF: PDFHexString.fromText("good.txt"),
        EF: { F: goodStream },
      }),
    )
    const missing = context.register(
      context.obj({ Type: "Filespec", F: PDFString.of("missing.txt") }),
    )
    document.catalog.set(
      PDFName.of("Names"),
      context.obj({
        EmbeddedFiles: context.obj({
          Names: [
            PDFHexString.fromText("good.txt"),
            good,
            PDFHexString.fromText("missing.txt"),
            missing,
          ],
        }),
      }),
    )
    const result = await run([pdfFile(await document.save(), "manual.pdf")])
    expect(fileBlockOf(result)).toMatchObject({ kind: "file", name: "good.txt" })
    expect(result.primaryText).toContain("Extracted 1 of 2 attachments: good.txt")
    expect(result.primaryText).toContain("missing.txt")
    expect(
      result.blocks.some(
        (block) => block.kind === "notice" && block.title === "Some attachments were skipped",
      ),
    ).toBe(true)
  })

  it("treats a wrong-type EF value as a skipped attachment", async () => {
    const document = await PDFDocument.create()
    document.addPage([300, 400])
    const context = document.context
    const goodStream = context.register(
      context.flateStream(textBytes("good\n"), {
        Type: "EmbeddedFile",
        Subtype: "text/plain",
      }),
    )
    const good = context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of("good.txt"),
        EF: { F: goodStream },
      }),
    )
    const broken = context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of("broken.txt"),
        EF: PDFString.of("not a dictionary"),
      }),
    )
    document.catalog.set(
      PDFName.of("Names"),
      context.obj({
        EmbeddedFiles: context.obj({
          Names: [
            PDFHexString.fromText("good.txt"),
            good,
            PDFHexString.fromText("broken.txt"),
            broken,
          ],
        }),
      }),
    )
    const result = await run([pdfFile(await document.save(), "manual.pdf")])
    expect(fileBlockOf(result)).toMatchObject({ kind: "file", name: "good.txt" })
    expect(result.primaryText).toContain("Extracted 1 of 2 attachments: good.txt")
    expect(result.primaryText).toContain("broken.txt")
    expect(
      result.blocks.some(
        (block) => block.kind === "notice" && block.title === "Some attachments were skipped",
      ),
    ).toBe(true)
  })

  it("treats a wrong-type EmbeddedFiles value as no attachments", async () => {
    const document = await PDFDocument.create()
    document.addPage([200, 200])
    document.catalog.set(
      PDFName.of("Names"),
      document.context.obj({ EmbeddedFiles: PDFString.of("not a name tree") }),
    )
    const result = await run([pdfFile(await document.save(), "plain.pdf")])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "No embedded attachments",
    })
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
  })

  it("skips an unsupported filter but still extracts the good stream", async () => {    const document = await PDFDocument.create()
    document.addPage([300, 400])
    const context = document.context
    const goodStream = context.register(
      context.flateStream(textBytes("good\n"), {
        Type: "EmbeddedFile",
        Subtype: "text/plain",
      }),
    )
    const badStream = context.register(
      context.stream(textBytes("bad\n"), {
        Type: "EmbeddedFile",
        Subtype: "text/plain",
        Filter: "Crypt",
      }),
    )
    const good = context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of("good.txt"),
        EF: { F: goodStream },
      }),
    )
    const bad = context.register(
      context.obj({
        Type: "Filespec",
        F: PDFString.of("bad.txt"),
        EF: { F: badStream },
      }),
    )
    document.catalog.set(
      PDFName.of("Names"),
      context.obj({
        EmbeddedFiles: context.obj({
          Names: [PDFHexString.fromText("good.txt"), good, PDFHexString.fromText("bad.txt"), bad],
        }),
      }),
    )
    const result = await run([pdfFile(await document.save(), "manual.pdf")])
    expect(fileBlockOf(result)).toMatchObject({ kind: "file", name: "good.txt" })
    expect(result.primaryText).toContain("Skipped:")
    expect(result.primaryText).toContain("bad.txt")
  })

  it("returns an error notice when every embedded stream fails", async () => {
    const result = await run([
      await manualAttachmentPdf({
        name: "bad.txt",
        bytes: textBytes("bad\n"),
        mimeType: "text/plain",
        filter: "Crypt",
      }),
    ])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No attachments could be extracted",
    })
    expect(result.primaryText).toContain("bad.txt")
  })

  it("returns an info notice for a PDF with no attachments", async () => {
    const document = await PDFDocument.create()
    document.addPage([200, 200])
    const result = await run([pdfFile(await document.save(), "plain.pdf")])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "No embedded attachments",
    })
    expect(result.primaryText).toContain("No embedded attachments were found.")
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
  })

  it("handles an attachment-only PDF with no pages", async () => {
    const document = await PDFDocument.create()
    await document.attach(textBytes("page-less\n"), "orphan.txt", { mimeType: "text/plain" })
    const result = await run([
      pdfFile(await document.save({ addDefaultPage: false }), "orphan.pdf"),
    ])
    expect(fileBlockOf(result)).toMatchObject({ kind: "file", name: "orphan.txt" })
  })

  it("returns an error notice for a non-PDF", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract PDF attachments",
      body: "notes.txt is not a PDF. Stage a PDF file and try again.",
    })
  })

  it("returns an error notice for an encrypted PDF", async () => {
    const result = await run([await encryptedPdf()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract PDF attachments",
    })
    if (result.blocks[0]?.kind === "notice") {
      expect(result.blocks[0].body).toContain("password-protected")
    }
  })

  it("returns an error notice when no file is staged", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to extract attachments from.",
    })
  })
})
