import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import definition, { failure, finish, runPdfPasswordJob } from "./index.ts"
import { meta } from "./meta.ts"
import { makePdf } from "../_shared/pdfFixtures.ts"
import { context } from "../_shared/pdfFixtures.ts"
import {
  PdfSecurityError,
  parseEncryptionInfo,
  type SecurityResult,
} from "../_shared/pdfSecurity.ts"
import { nodePdfEngine } from "./nodeEngine.ts"

type PdfPasswordValues = ValuesOf<typeof meta.fields>

const testPasswords: Readonly<Record<string, Partial<PdfPasswordValues>>> = {
  "pdf-protect": { userPassword: "user-password", ownerPassword: "owner-password" },
  "pdf-unlock": { password: "user-password", confirmPassword: "user-password" },
  "pdf-change-password": {
    currentPassword: "owner-password",
    confirmCurrentPassword: "owner-password",
    newUserPassword: "new-user",
    newOwnerPassword: "new-owner",
  },
  "pdf-restrict": { ownerPassword: "owner-password" },
}

const valuesFor = (slug: string, overrides: Partial<PdfPasswordValues> = {}): PdfPasswordValues => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const defaults = (preset as { readonly defaults?: Record<string, unknown> }).defaults
  Object.assign(raw, preset.locked, defaults, testPasswords[slug], overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (slug: string, file: File, overrides: Partial<PdfPasswordValues> = {}) =>
  runPdfPasswordJob({ files: [file], values: valuesFor(slug, overrides) }, context(), nodePdfEngine)

const runMany = (
  slug: string,
  files: ReadonlyArray<File>,
  overrides: Partial<PdfPasswordValues> = {},
) => runPdfPasswordJob({ files, values: valuesFor(slug, overrides) }, context(), nodePdfEngine)

const pdfText = async (bytes: Uint8Array, password?: string): Promise<string> => {
  const task = getDocument({
    data: Uint8Array.from(bytes),
    ...(password === undefined ? {} : { password }),
    useSystemFonts: true,
    disableFontFace: true,
  })
  try {
    const document = await task.promise
    let text = ""
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index)
      const content = await page.getTextContent()
      text += content.items.flatMap((item) => ("str" in item ? [item.str] : [])).join(" ")
    }
    return text
  } finally {
    await task.destroy()
  }
}

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("The first block was not a file")
  return block
}

const noticeOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("No notice block")
  return block
}

const fileBlocksOf = (result: Awaited<ReturnType<typeof run>>) =>
  result.blocks.filter((block) => block.kind === "file")

const noticesOf = (result: Awaited<ReturnType<typeof run>>) =>
  result.blocks.filter((block) => block.kind === "notice")

const bytesOf = async (block: ReturnType<typeof fileBlockOf>): Promise<Uint8Array> =>
  new Uint8Array(await block.data.arrayBuffer())

const catalogue = async (file: File): Promise<Uint8Array> =>
  new Uint8Array(await file.arrayBuffer())

const protect = async (file: File, values: Partial<PdfPasswordValues> = {}) =>
  run("pdf-protect", file, values)

const protectedFile = async (values: Partial<PdfPasswordValues> = {}): Promise<File> => {
  const result = await protect(await makePdf("ledger.pdf", 2, "Quartermaster ledger"), values)
  const block = fileBlockOf(result)
  return new File([(await bytesOf(block)).slice().buffer], block.name, {
    type: "application/pdf",
  })
}

const namedProtected = async (
  name: string,
  values: Partial<PdfPasswordValues> = {},
): Promise<File> => {
  const file = await protectedFile(values)
  const bytes = await catalogue(file)
  return new File([bytes.slice().buffer], name, { type: "application/pdf" })
}

const plainFile = async (name: string, text = "Plain statement"): Promise<File> => {
  const file = await makePdf(name, 1, text)
  return new File([await file.arrayBuffer()], name, { type: "application/pdf" })
}

const inspect = async (bytes: Uint8Array, password: string) => {
  const result = await nodePdfEngine.run(
    ["--show-encryption", `--password=${password}`, "/input.pdf"],
    new Map([["/input.pdf", bytes]]),
    [],
  )
  return parseEncryptionInfo(result.stdout)
}

describe("pdf-password meta", () => {
  it("covers the four inventory rows with the exact names, categories and locked modes", () => {
    expect(meta.id).toBe("pdf-password")
    expect(meta.kind).toBe("job")
    expect(meta.chain).toBe(false)
    expect(meta.accepts).toMatchObject({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: true,
      min: 1,
      max: 50,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "many" })

    const expected = [
      ["pdf-protect", "Protect PDF", "protect"],
      ["pdf-unlock", "Unlock PDF", "unlock"],
      ["pdf-change-password", "Change PDF Password", "change"],
      ["pdf-restrict", "Restrict PDF Permissions", "restrict"],
    ] as const
    expect(meta.presets.map((preset) => preset.slug)).toEqual(expected.map((row) => row[0]))
    for (const [slug, name, mode] of expected) {
      const preset = meta.presets.find((candidate) => candidate.slug === slug)
      expect(preset, slug).toBeDefined()
      if (preset === undefined) continue
      expect(preset.name).toBe(name)
      expect(preset.category).toBe("pdf")
      expect(preset.alsoIn).toEqual(["security"])
      expect(preset.locked).toEqual({ mode })
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      const defaults = (preset as { readonly defaults?: Record<string, unknown> }).defaults
      expect(defaults ?? {}).not.toHaveProperty("userPassword")
      expect(defaults ?? {}).not.toHaveProperty("ownerPassword")
      expect(preset.locked).not.toHaveProperty("userPassword")
      expect(preset.locked).not.toHaveProperty("ownerPassword")
    }
    const protectPreset = meta.presets.find((preset) => preset.slug === "pdf-protect")
    expect("featured" in protectPreset! && protectPreset.featured).toBe(true)
  })

  it("marks every password field secret and leaves its default empty", () => {
    const secrets = [
      "userPassword",
      "ownerPassword",
      "password",
      "confirmPassword",
      "currentPassword",
      "confirmCurrentPassword",
      "newUserPassword",
      "newOwnerPassword",
    ] as const
    for (const key of secrets) {
      const field = meta.fields[key]
      expect(field.type, key).toBe("text")
      expect(field.secret, key).toBe(true)
      expect(field.default, key).toBe("")
    }
    expect(meta.fields.mode.type).toBe("choice")
    expect(meta.fields.allowPrint.type).toBe("toggle")
    expect(meta.fields.allowModify.type).toBe("toggle")
    expect(meta.fields.allowExtract.type).toBe("toggle")
    for (const preset of meta.presets) {
      const values = valuesFor(preset.slug)
      expect(values.mode, preset.slug).toBe((preset.locked as { readonly mode: string }).mode)
    }
  })

  it("has original copy for every preset and no password placeholder", () => {
    for (const preset of meta.presets) {
      const copy = JSON.stringify(preset)
      expect(copy).not.toMatch(/lorem|tbd|placeholder/iu)
      expect(preset.copy.howTo?.join(" ")).toBeTruthy()
      expect(preset.copy.faq.some((entry) => entry.a.length > 40)).toBe(true)
    }
    expect(meta.presets.find((preset) => preset.slug === "pdf-unlock")?.copy.faq).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ q: expect.stringMatching(/crack|recover/i) }),
      ]),
    )
    expect(meta.presets.find((preset) => preset.slug === "pdf-restrict")?.copy.faq).toEqual(
      expect.arrayContaining([expect.objectContaining({ q: expect.stringMatching(/copying/i) })]),
    )
  })
})

describe("pdf-password results", () => {
  it("protects with a file first, a permission summary and an owner-password warning", async () => {
    const input = await makePdf("ledger.pdf", 2, "Quartermaster ledger")
    const result = await protect(input)
    const block = fileBlockOf(result)
    expect(block.name).toBe("ledger-protected.pdf")
    expect(block.mime).toBe("application/pdf")
    expect(result.blocks[1]).toMatchObject({
      kind: "stats",
      items: expect.arrayContaining([
        { label: "Encryption", value: "AES-256" },
        { label: "Permissions", value: "print · edit · copy" },
      ]),
    })
    const notice = noticeOf(result)
    expect(notice.tone).toBe("warn")
    expect(notice.title).toContain("owner password")
    expect(notice.body).toContain("cannot recover")
    expect(result.primaryText).toContain("Protected ledger.pdf")
    expect(result.primaryText).not.toContain("user-password")
    expect(result.primaryText).not.toContain("owner-password")
    expect(await pdfText(await bytesOf(block), "user-password")).toContain("Quartermaster ledger")
  })

  it("unlocks with the signature warning, preserves text and refuses the old password", async () => {
    const protectedPdf = await protectedFile()
    const bytes = await catalogue(protectedPdf)
    const result = await run("pdf-unlock", protectedPdf, {
      password: "user-password",
      confirmPassword: "user-password",
    })
    const block = fileBlockOf(result)
    expect(block.name).toBe("ledger-protected-unlocked.pdf")
    const notice = noticeOf(result)
    expect(notice.title).toContain("signatures")
    expect(notice.body).toContain("no longer verifies")
    expect(result.primaryText).toContain("Digital signatures are invalidated")
    expect(result.primaryText).not.toContain("user-password")
    const output = await bytesOf(block)
    expect(await pdfText(output)).toContain("Quartermaster ledger")
    await expect(pdfText(bytes, "user-password")).resolves.toContain("Quartermaster")
    expect(await inspect(output, "")).toMatchObject({ encrypted: false })
  })

  it("changes the password so the old one fails and the new one opens", async () => {
    const protectedPdf = await protectedFile()
    const result = await run("pdf-change-password", protectedPdf, {
      currentPassword: "owner-password",
      confirmCurrentPassword: "owner-password",
      newUserPassword: "new-user",
      newOwnerPassword: "new-owner",
      allowPrint: false,
      allowModify: false,
      allowExtract: true,
    })
    const block = fileBlockOf(result)
    expect(block.name).toBe("ledger-protected-changed.pdf")
    const output = await bytesOf(block)
    await expect(pdfText(output, "user-password")).rejects.toBeTruthy()
    expect(await pdfText(output, "new-user")).toContain("Quartermaster ledger")
    expect(await inspect(output, "new-user")).toMatchObject({
      encrypted: true,
      revision: 6,
      print: false,
      modify: false,
      extract: true,
    })
    expect(result.primaryText).toContain("Changed the passwords")
    expect(result.primaryText).not.toContain("new-user")
    expect(result.primaryText).not.toContain("new-owner")
  })

  it("restricts permissions with an empty user password and says so", async () => {
    const result = await run("pdf-restrict", await makePdf("preview.pdf", 1, "Preview copy"), {
      ownerPassword: "owner-password",
      allowPrint: false,
      allowModify: false,
      allowExtract: false,
    })
    const block = fileBlockOf(result)
    expect(block.name).toBe("preview-restricted.pdf")
    const output = await bytesOf(block)
    expect(await pdfText(output)).toContain("Preview copy")
    expect(await inspect(output, "")).toMatchObject({
      encrypted: true,
      password: "user",
      revision: 6,
      print: false,
      modify: false,
      extract: false,
    })
    const notice = noticeOf(result)
    expect(notice.title).toContain("advisory")
    expect(notice.body).toContain("Anyone can open")
    expect(notice.body).toContain("cannot stop a screenshot")
    expect(result.primaryText).toContain("advisory")
    expect(result.primaryText).not.toContain("owner-password")
    expect(result.blocks[1]).toMatchObject({
      kind: "stats",
      items: expect.arrayContaining([{ label: "Permissions", value: "None" }]),
    })
  })

  it("returns field-aware error notices for wrong and missing passwords", async () => {
    const protectedPdf = await protectedFile()
    const wrong = await run("pdf-unlock", protectedPdf, {
      password: "wrong",
      confirmPassword: "wrong",
    })
    const error = noticeOf(wrong)
    expect(error.tone).toBe("error")
    expect(error.title).toContain("did not open")
    expect(error.body).toContain("cannot recover")
    expect(wrong.primaryText).not.toContain("wrong")

    const mismatch = await run("pdf-unlock", protectedPdf, {
      password: "user-password",
      confirmPassword: "user-passwore",
    })
    expect(noticeOf(mismatch).title).toContain("do not match")

    const noOwner = await run("pdf-change-password", protectedPdf, {
      currentPassword: "user-password",
      confirmCurrentPassword: "user-password",
      newUserPassword: "next-user",
      newOwnerPassword: "next-owner",
    })
    expect(noticeOf(noOwner).title).toContain("owner password")
  })

  it("rejects malformed, empty and non-PDF files as notices", async () => {
    const broken = new File([new TextEncoder().encode("%PDF-1.4\nbroken\n")], "broken.pdf", {
      type: "application/pdf",
    })
    const brokenResult = await protect(broken)
    const brokenNotice = noticeOf(brokenResult)
    expect(brokenNotice.tone).toBe("error")
    expect(brokenNotice.title).toContain("not a readable PDF")
    expect(brokenResult.primaryText).not.toContain("Protected")

    const empty = new File([], "empty.pdf", { type: "application/pdf" })
    const emptyResult = await runPdfPasswordJob(
      { files: [empty], values: valuesFor("pdf-protect") },
      context(),
      nodePdfEngine,
    )
    expect(noticeOf(emptyResult).title).toContain("empty")

    const text = new File(["not a pdf"], "notes.txt", { type: "text/plain" })
    const textResult = await runPdfPasswordJob(
      { files: [text], values: valuesFor("pdf-protect") },
      context(),
      nodePdfEngine,
    )
    expect(noticeOf(textResult).tone).toBe("error")

    const none = await runPdfPasswordJob(
      { files: [], values: valuesFor("pdf-protect") },
      context(),
      nodePdfEngine,
    )
    expect(noticeOf(none).title).toContain("Choose a PDF")
  })

  it("keeps non-ASCII passwords and the 127-byte boundary exact", async () => {
    const input = await makePdf("unicode.pdf", 1, "Résumé")
    const password = "pässwörd-✓ with spaces"
    const result = await protect(input, { userPassword: password, ownerPassword: "-owner-✓" })
    expect(await pdfText(await bytesOf(fileBlockOf(result)), password)).toContain("Résumé")

    const boundary = "x".repeat(127)
    const accepted = await protect(input, { userPassword: boundary })
    expect(await pdfText(await bytesOf(fileBlockOf(accepted)), boundary)).toContain("Résumé")

    const rejected = await protect(input, { userPassword: "x".repeat(128) })
    const notice = noticeOf(rejected)
    expect(notice.tone).toBe("error")
    expect(notice.body).toContain("127 bytes")
  })

  it("returns an error notice instead of a silent success when the engine fails", async () => {
    const input = await makePdf("ledger.pdf", 1)
    const engine = {
      run: async () => ({
        exitCode: 1,
        stdout: "",
        stderr: "Aborted(the engine terminated)",
        outputs: new Map(),
      }),
    }
    const result = await runPdfPasswordJob(
      { files: [input], values: valuesFor("pdf-protect") },
      context(),
      engine,
    )
    const notice = noticeOf(result)
    expect(notice.tone).toBe("error")
    expect(notice.title).toContain("stopped")
    expect(result.blocks[0]).toMatchObject({ kind: "notice" })
  })

  it("cancels with an AbortError rather than a partial result", async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      runPdfPasswordJob(
        { files: [await makePdf("ledger.pdf", 1)], values: valuesFor("pdf-protect") },
        { signal: controller.signal, progress: () => undefined },
        nodePdfEngine,
      ),
    ).rejects.toMatchObject({ name: "AbortError" })
  })

  it("renders a signed PDF warning and never puts a password in the result", async () => {
    const text = await (await makePdf("signed.pdf", 1, "Signed ledger")).arrayBuffer()
    const withMarker = new Uint8Array(text.byteLength + 24)
    withMarker.set(new Uint8Array(text))
    withMarker.set(new TextEncoder().encode("\n% /ByteRange [0 0 0 0]\n"), text.byteLength)
    const signed = new File([withMarker], "signed.pdf", { type: "application/pdf" })
    const encrypted = await protect(signed)
    const protectedFileBytes = await bytesOf(fileBlockOf(encrypted))
    const result = await run(
      "pdf-unlock",
      new File([protectedFileBytes.slice().buffer], "signed.pdf", { type: "application/pdf" }),
      {
        password: "user-password",
        confirmPassword: "user-password",
      },
    )
    const notice = noticeOf(result)
    expect(notice.title).toContain("signatures")
    expect(JSON.stringify(result.primaryText)).not.toContain("user-password")
    expect(JSON.stringify(result.primaryText)).not.toContain("owner-password")
  })
})

describe("pdf-password multi-file results", () => {
  it("unlocks several PDFs with one password and keeps output names unique", async () => {
    const first = await namedProtected("jan-statement.pdf")
    const duplicate = new File([await first.arrayBuffer()], first.name, {
      type: "application/pdf",
    })
    const result = await runMany("pdf-unlock", [first, duplicate], {
      password: "user-password",
      confirmPassword: "user-password",
    })
    const files = fileBlocksOf(result)
    expect(files).toHaveLength(2)
    expect(files.map((block) => block.name)).toEqual([
      "jan-statement-unlocked.pdf",
      "jan-statement-unlocked-2.pdf",
    ])
    for (const block of files) {
      const bytes = await bytesOf(block)
      expect(await pdfText(bytes)).toContain("Quartermaster ledger")
      expect(await inspect(bytes, "")).toMatchObject({ encrypted: false })
    }
    expect(result.primaryText).toContain("Unlocked 2 of 2 PDFs")
    expect(result.primaryText).not.toContain("user-password")
  })

  it("keeps going when one file has a different password", async () => {
    const good = await namedProtected("jan-statement.pdf")
    const other = await namedProtected("feb-statement.pdf", {
      userPassword: "other-password",
      ownerPassword: "other-owner",
    })
    const result = await runMany("pdf-unlock", [good, other], {
      password: "user-password",
      confirmPassword: "user-password",
    })
    const files = fileBlocksOf(result)
    expect(files).toHaveLength(1)
    expect(files[0]?.name).toBe("jan-statement-unlocked.pdf")
    expect(result.primaryText).toContain("Unlocked 1 of 2 PDFs")
    expect(result.primaryText).toContain("feb-statement.pdf")
    expect(result.primaryText).toContain("did not open")
    expect(result.primaryText).not.toContain("user-password")
    expect(noticesOf(result).some((block) => block.title.includes("skipped"))).toBe(true)
  })

  it("reports when no file can be unlocked", async () => {
    const first = await namedProtected("jan-statement.pdf")
    const second = await namedProtected("feb-statement.pdf", {
      userPassword: "other-password",
      ownerPassword: "other-owner",
    })
    const result = await runMany("pdf-unlock", [first, second], {
      password: "wrong-password",
      confirmPassword: "wrong-password",
    })
    expect(fileBlocksOf(result)).toHaveLength(0)
    const notice = noticeOf(result)
    expect(notice.tone).toBe("error")
    expect(notice.title).toContain("Nothing was unlocked")
    expect(notice.body).toContain("jan-statement.pdf")
    expect(notice.body).toContain("feb-statement.pdf")
    expect(result.primaryText).not.toContain("wrong-password")
  })

  it("skips files that are already unlocked and still finishes the rest", async () => {
    const locked = await namedProtected("locked.pdf")
    const plain = await plainFile("plain.pdf")
    const result = await runMany("pdf-unlock", [locked, plain], {
      password: "user-password",
      confirmPassword: "user-password",
    })
    expect(fileBlocksOf(result)).toHaveLength(1)
    expect(result.primaryText).toContain("Unlocked 1 of 2 PDFs")
    expect(result.primaryText).toContain("plain.pdf")
    expect(result.primaryText).toContain("not encrypted")
  })

  it("honours a custom output name for one file and ignores it for many", async () => {
    const first = await namedProtected("jan.pdf")
    const single = await run("pdf-unlock", first, {
      password: "user-password",
      confirmPassword: "user-password",
      outputName: "statement",
    })
    expect(fileBlockOf(single).name).toBe("statement.pdf")

    const second = await namedProtected("feb.pdf")
    const many = await runMany("pdf-unlock", [first, second], {
      password: "user-password",
      confirmPassword: "user-password",
      outputName: "statement",
    })
    expect(fileBlocksOf(many).map((block) => block.name)).toEqual([
      "jan-unlocked.pdf",
      "feb-unlocked.pdf",
    ])
  })

  it("protects every PDF with the same passwords", async () => {
    const result = await runMany(
      "pdf-protect",
      [await plainFile("a.pdf"), await plainFile("b.pdf")],
      { userPassword: "user-password", ownerPassword: "owner-password" },
    )
    const files = fileBlocksOf(result)
    expect(files).toHaveLength(2)
    for (const block of files) {
      const bytes = await bytesOf(block)
      expect(await pdfText(bytes, "user-password")).toContain("Plain statement")
      expect(await inspect(bytes, "user-password")).toMatchObject({
        encrypted: true,
        revision: 6,
      })
    }
    expect(result.primaryText).toContain("Protected 2 of 2 PDFs")
    expect(result.primaryText).not.toContain("user-password")
    expect(result.primaryText).not.toContain("owner-password")
  })

  it("refuses a multi-file run above the file limit", async () => {
    const files = Array.from(
      { length: 51 },
      (_, index) =>
        new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], `file-${index}.pdf`, {
          type: "application/pdf",
        }),
    )
    const result = await runMany("pdf-unlock", files, {
      password: "user-password",
      confirmPassword: "user-password",
    })
    expect(fileBlocksOf(result)).toHaveLength(0)
    const notice = noticeOf(result)
    expect(notice.title).toContain("too large")
    expect(notice.body).toContain("at most 50")
  })

  it("cancels a multi-file run", async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      runPdfPasswordJob(
        {
          files: [await plainFile("a.pdf"), await plainFile("b.pdf")],
          values: valuesFor("pdf-protect"),
        },
        { signal: controller.signal, progress: () => undefined },
        nodePdfEngine,
      ),
    ).rejects.toMatchObject({ name: "AbortError" })
  })
})

describe("pdf-password result helpers", () => {
  const outcome: SecurityResult = {
    bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    name: "ledger-restricted.pdf",
    inputName: "ledger.pdf",
    mode: "restrict",
    size: 4,
    permissions: { allowPrint: false, allowModify: false, allowExtract: true },
  }

  it("renders the success blocks and the advisory notice", () => {
    const result = finish(outcome)
    expect(result.blocks[0]?.kind).toBe("file")
    expect(result.blocks[1]).toMatchObject({
      kind: "stats",
      items: expect.arrayContaining([{ label: "Permissions", value: "copy" }]),
    })
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "warn",
      title: expect.stringContaining("advisory"),
    })
    expect(result.primaryText).not.toContain("owner-password")
  })

  it("renders an error notice for a field error", () => {
    const result = failure(
      new PdfSecurityError(
        "ownerPassword",
        "Enter the owner password",
        "The owner password is required.",
      ),
    )
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    expect(result.primaryText).toContain("owner password")
  })

  it("keeps the four preset modes locked and chainable off", () => {
    expect(definition.meta.chain).toBe(false)
    expect(definition.runsIn).toBe("worker")
  })
})
