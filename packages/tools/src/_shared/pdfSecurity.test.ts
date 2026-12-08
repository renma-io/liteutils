import { describe, expect, it } from "vitest"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { makePdf } from "./pdfFixtures.ts"
import {
  PASSWORD_MAX_BYTES,
  PdfSecurityError,
  classifyEngineFailure,
  defaultOutputName,
  outputNameForMode,
  parseEncryptionInfo,
  passwordBytes,
  passwordIssue,
  permissionArgs,
  runSecurityOperation,
  validateValues,
  type PdfEngineResult,
  type SecurityValues,
} from "./pdfSecurity.ts"
import { nodePdfEngine } from "../pdf-password/nodeEngine.ts"

const values = (overrides: Partial<SecurityValues> = {}): SecurityValues => ({
  mode: "protect",
  userPassword: "user-password",
  ownerPassword: "owner-password",
  password: "",
  confirmPassword: "",
  currentPassword: "",
  confirmCurrentPassword: "",
  newUserPassword: "",
  newOwnerPassword: "",
  outputName: "",
  allowPrint: true,
  allowModify: true,
  allowExtract: true,
  ...overrides,
})

const fixture = async (name = "ledger.pdf", pages = 2): Promise<Uint8Array> =>
  new Uint8Array(await (await makePdf(name, pages, "Quartermaster ledger")).arrayBuffer())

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
      text += content.items
        .flatMap((item) => ("str" in item ? [item.str] : []))
        .join(" ")
      text += "\n"
    }
    return text
  } finally {
    await task.destroy()
  }
}

const expectFailure = async (
  work: Promise<unknown>,
  field: string | null,
): Promise<PdfSecurityError> => {
  try {
    await work
  } catch (cause) {
    expect(cause).toBeInstanceOf(PdfSecurityError)
    const error = cause as PdfSecurityError
    expect(error.field).toBe(field)
    return error
  }
  throw new Error("Expected a PdfSecurityError")
}

const encryptionOutput = (extra: string): PdfEngineResult => ({
  exitCode: 0,
  stdout: `R = 6
P = -3392
User password = secret-user
Supplied password is owner password
extract for accessibility: allowed
extract for any purpose: not allowed
print low resolution: not allowed
print high resolution: not allowed
modify document assembly: not allowed
modify forms: not allowed
modify annotations: not allowed
modify other: not allowed
modify anything: not allowed
${extra}`,
  stderr: "",
  outputs: new Map(),
})

describe("pdfSecurity helpers", () => {
  it("counts password limits in UTF-8 bytes and never trims", () => {
    expect(PASSWORD_MAX_BYTES).toBe(127)
    expect(passwordBytes("abc")).toBe(3)
    expect(passwordBytes("é")).toBe(2)
    expect(passwordBytes("✓")).toBe(3)
    expect(passwordIssue("a".repeat(127))).toBeUndefined()
    expect(passwordIssue("a".repeat(128))).toContain("127 bytes")
    expect(passwordIssue("é".repeat(64))).toContain("128 bytes")
    expect(passwordIssue("nul\u0000byte")).toContain("NUL")
    // Spaces and leading dashes are part of the password.
    expect(passwordIssue("  spaced  ")).toBeUndefined()
    expect(passwordIssue("--leading-dash")).toBeUndefined()
  })

  it("validates every preset without normalizing the password", () => {
    expect(() => validateValues(values())).not.toThrow()
    expect(() => validateValues(values({ userPassword: "" }))).toThrow(/required/i)
    expect(() => validateValues(values({ ownerPassword: "" }))).toThrow(/required/i)
    expect(() =>
      validateValues(values({ mode: "unlock", password: "same", confirmPassword: "other" })),
    ).toThrow(/do not match/i)
    expect(() =>
      validateValues(
        values({
          mode: "unlock",
          password: "  spaced  ",
          confirmPassword: "  spaced  ",
        }),
      ),
    ).not.toThrow()
    expect(() =>
      validateValues(
        values({
          mode: "change",
          currentPassword: "owner",
          confirmCurrentPassword: "owner",
          newUserPassword: "new-user",
          newOwnerPassword: "new-owner",
        }),
      ),
    ).not.toThrow()
    expect(() =>
      validateValues(
        values({
          mode: "change",
          currentPassword: "owner",
          confirmCurrentPassword: "different",
          newUserPassword: "new-user",
          newOwnerPassword: "new-owner",
        }),
      ),
    ).toThrow(/do not match/i)
    expect(() => validateValues(values({ mode: "restrict", userPassword: "" }))).not.toThrow()
    expect(() => validateValues(values({ mode: "restrict", ownerPassword: "" }))).toThrow()
  })

  it("maps each permission to the 256-bit qpdf flag", () => {
    expect(permissionArgs({ allowPrint: true, allowModify: true, allowExtract: true })).toEqual([
      "--print=full",
      "--modify=all",
      "--extract=y",
    ])
    expect(permissionArgs({ allowPrint: false, allowModify: false, allowExtract: false })).toEqual([
      "--print=none",
      "--modify=none",
      "--extract=n",
    ])
  })

  it("names outputs from the input and the mode, and keeps a requested name", () => {
    expect(defaultOutputName("protect", "ledger.pdf")).toBe("ledger-protected.pdf")
    expect(defaultOutputName("unlock", "ledger.PDF")).toBe("ledger-unlocked.pdf")
    expect(defaultOutputName("change", "no-extension")).toBe("no-extension-changed.pdf")
    expect(defaultOutputName("restrict", "a/b.pdf")).toBe("a/b-restricted.pdf")
    expect(outputNameForMode("protect", "ledger.pdf", "safe copy")).toBe("safe copy.pdf")
    expect(outputNameForMode("protect", "ledger.pdf", "safe.pdf")).toBe("safe.pdf")
    expect(outputNameForMode("protect", "ledger.pdf", "   ")).toBe("ledger-protected.pdf")
  })

  it("parses encryption state, owner/user passwords and permission flags", () => {
    const restricted = parseEncryptionInfo(encryptionOutput("").stdout)
    expect(restricted).toEqual({
      encrypted: true,
      password: "owner",
      revision: 6,
      print: false,
      modify: false,
      extract: false,
    })
    expect(parseEncryptionInfo("File is not encrypted\n")).toMatchObject({
      encrypted: false,
      password: "none",
      revision: null,
    })
    expect(parseEncryptionInfo("Incorrect password supplied\nR = 6\n")).toMatchObject({
      encrypted: true,
      password: "incorrect",
      revision: 6,
    })
    expect(
      parseEncryptionInfo(
        "R = 4\nSupplied password is user password\nextract for any purpose: allowed\nprint high resolution: allowed\nmodify anything: allowed\n",
      ),
    ).toMatchObject({
      encrypted: true,
      password: "user",
      revision: 4,
      print: true,
      modify: true,
      extract: true,
    })
  })

  it("maps engine failures to a field without copying engine text", () => {
    const invalidPassword: PdfEngineResult = {
      exitCode: 2,
      stdout: "",
      stderr: "qpdf: /input.pdf: invalid password",
      outputs: new Map(),
    }
    try {
      classifyEngineFailure(invalidPassword, "unlock")
    } catch (cause) {
      const error = cause as PdfSecurityError
      expect(error.field).toBe("password")
      expect(error.message).not.toContain("invalid password")
      expect(error.message).toContain("cannot recover")
    }
    try {
      classifyEngineFailure(invalidPassword, "change")
    } catch (cause) {
      expect((cause as PdfSecurityError).field).toBe("currentPassword")
    }
    try {
      classifyEngineFailure(
        { exitCode: 2, stdout: "", stderr: "can't find PDF header", outputs: new Map() },
        "protect",
      )
    } catch (cause) {
      expect((cause as PdfSecurityError).field).toBe("file")
      expect((cause as PdfSecurityError).title).toContain("not a readable PDF")
    }
    try {
      classifyEngineFailure(
        {
          exitCode: 1,
          stdout: "",
          stderr: "Aborted(the engine terminated)",
          outputs: new Map(),
        },
        "protect",
      )
    } catch (cause) {
      expect((cause as PdfSecurityError).title).toContain("stopped")
    }
    try {
      classifyEngineFailure(
        { exitCode: 1, stdout: "", stderr: "unknown failure", outputs: new Map() },
        "protect",
      )
    } catch (cause) {
      expect((cause as PdfSecurityError).field).toBeNull()
      expect((cause as PdfSecurityError).message).not.toContain("unknown failure")
    }
  })
})

describe("pdfSecurity interop", () => {
  it("protects with AES-256, opens with pdf.js, and unlocks with the text intact", async () => {
    const input = await fixture()
    const protectedResult = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values() },
      nodePdfEngine,
    )
    expect(protectedResult.name).toBe("ledger-protected.pdf")
    expect(protectedResult.bytes.slice(0, 5)).toEqual(new TextEncoder().encode("%PDF-"))
    await expect(pdfText(protectedResult.bytes)).rejects.toBeTruthy()
    expect(await pdfText(protectedResult.bytes, "user-password")).toContain("Quartermaster ledger")
    await expect(pdfText(protectedResult.bytes, "wrong")).rejects.toBeTruthy()

    const unlocked = await runSecurityOperation(
      {
        bytes: protectedResult.bytes,
        fileName: "ledger-protected.pdf",
        values: values({
          mode: "unlock",
          userPassword: "",
          ownerPassword: "",
          password: "user-password",
          confirmPassword: "user-password",
        }),
      },
      nodePdfEngine,
    )
    expect(unlocked.name).toBe("ledger-protected-unlocked.pdf")
    expect(await pdfText(unlocked.bytes)).toContain("Quartermaster ledger")
    expect(await pdfText(unlocked.bytes)).toContain("page 2")
  })

  it("unlocks with the owner password when only the owner password is known", async () => {
    const input = await fixture()
    const protectedResult = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values() },
      nodePdfEngine,
    )
    const unlocked = await runSecurityOperation(
      {
        bytes: protectedResult.bytes,
        fileName: "ledger.pdf",
        values: values({
          mode: "unlock",
          userPassword: "",
          ownerPassword: "",
          password: "owner-password",
          confirmPassword: "owner-password",
        }),
      },
      nodePdfEngine,
    )
    expect(await pdfText(unlocked.bytes)).toContain("Quartermaster ledger")
  })

  it("changes passwords so the old one fails and the new one works", async () => {
    const input = await fixture()
    const protectedResult = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values() },
      nodePdfEngine,
    )
    const changed = await runSecurityOperation(
      {
        bytes: protectedResult.bytes,
        fileName: "ledger-protected.pdf",
        values: values({
          mode: "change",
          password: "",
          confirmPassword: "",
          currentPassword: "owner-password",
          confirmCurrentPassword: "owner-password",
          newUserPassword: "new-user",
          newOwnerPassword: "new-owner",
          allowPrint: false,
          allowModify: false,
          allowExtract: false,
        }),
      },
      nodePdfEngine,
    )
    expect(changed.name).toBe("ledger-protected-changed.pdf")
    await expect(pdfText(changed.bytes, "user-password")).rejects.toBeTruthy()
    expect(await pdfText(changed.bytes, "new-user")).toContain("Quartermaster ledger")
    const info = parseEncryptionInfo(
      (
        await nodePdfEngine.run(
          ["--show-encryption", "--password=new-user", "/input.pdf"],
          new Map([["/input.pdf", changed.bytes]]),
          [],
        )
      ).stdout,
    )
    expect(info).toMatchObject({
      encrypted: true,
      revision: 6,
      print: false,
      modify: false,
      extract: false,
    })
  })

  it("restricts permissions with an empty user password", async () => {
    const input = await fixture()
    const restricted = await runSecurityOperation(
      {
        bytes: input,
        fileName: "ledger.pdf",
        values: values({
          mode: "restrict",
          userPassword: "",
          ownerPassword: "owner-password",
          allowPrint: false,
          allowModify: false,
          allowExtract: true,
        }),
      },
      nodePdfEngine,
    )
    expect(restricted.name).toBe("ledger-restricted.pdf")
    expect(await pdfText(restricted.bytes)).toContain("Quartermaster ledger")
    const inspected = await nodePdfEngine.run(
      ["--show-encryption", "--password=owner-password", "/input.pdf"],
      new Map([["/input.pdf", restricted.bytes]]),
      [],
    )
    const info = parseEncryptionInfo(inspected.stdout)
    expect(info).toMatchObject({
      encrypted: true,
      password: "owner",
      revision: 6,
      print: false,
      modify: false,
      extract: true,
    })
  })

  it("unlocks a restricted file with its owner password", async () => {
    const input = await fixture()
    const restricted = await runSecurityOperation(
      {
        bytes: input,
        fileName: "ledger.pdf",
        values: values({
          mode: "restrict",
          userPassword: "",
          ownerPassword: "owner-password",
          allowPrint: false,
          allowModify: false,
          allowExtract: false,
        }),
      },
      nodePdfEngine,
    )
    const unlocked = await runSecurityOperation(
      {
        bytes: restricted.bytes,
        fileName: "ledger.pdf",
        values: values({
          mode: "unlock",
          userPassword: "",
          ownerPassword: "",
          password: "owner-password",
          confirmPassword: "owner-password",
        }),
      },
      nodePdfEngine,
    )
    expect(await pdfText(unlocked.bytes)).toContain("Quartermaster ledger")
  })

  it("reads and unlocks AES-128 and both RC4 revisions", async () => {
    const input = await fixture()
    const cases: ReadonlyArray<{
      readonly label: string
      readonly args: ReadonlyArray<string>
    }> = [
      {
        label: "aes-128",
        args: [
          "--encrypt",
          "--user-password=user-password",
          "--owner-password=owner-password",
          "--bits=128",
          "--use-aes=y",
          "--",
          "/input.pdf",
          "/out.pdf",
        ],
      },
      {
        label: "rc4-128",
        args: [
          "--allow-weak-crypto",
          "--encrypt",
          "--user-password=user-password",
          "--owner-password=owner-password",
          "--bits=128",
          "--use-aes=n",
          "--",
          "/input.pdf",
          "/out.pdf",
        ],
      },
      {
        label: "rc4-40",
        args: [
          "--allow-weak-crypto",
          "--encrypt",
          "--user-password=user-password",
          "--owner-password=owner-password",
          "--bits=40",
          "--",
          "/input.pdf",
          "/out.pdf",
        ],
      },
    ]
    for (const entry of cases) {
      const encrypted = await nodePdfEngine.run(
        entry.args,
        new Map([["/input.pdf", input]]),
        ["/out.pdf"],
      )
      expect(encrypted.exitCode, entry.label).toBe(0)
      const bytes = encrypted.outputs.get("/out.pdf")
      expect(bytes, entry.label).toBeDefined()
      if (bytes === undefined) continue
      expect(await pdfText(bytes, "user-password"), entry.label).toContain("Quartermaster ledger")
      const unlocked = await runSecurityOperation(
        {
          bytes,
          fileName: "ledger.pdf",
          values: values({
            mode: "unlock",
            userPassword: "",
            ownerPassword: "",
            password: "user-password",
            confirmPassword: "user-password",
          }),
        },
        nodePdfEngine,
      )
      expect(await pdfText(unlocked.bytes), entry.label).toContain("Quartermaster ledger")
    }
  })

  it("accepts non-ASCII, spaces and dashes exactly, and rejects 128 bytes", async () => {
    const input = await fixture()
    const password = "  pässwörd-✓ --  "
    const protectedResult = await runSecurityOperation(
      {
        bytes: input,
        fileName: "ledger.pdf",
        values: values({ userPassword: password, ownerPassword: "-owner-✓" }),
      },
      nodePdfEngine,
    )
    expect(await pdfText(protectedResult.bytes, password)).toContain("Quartermaster ledger")
    await expect(pdfText(protectedResult.bytes, password.trim())).rejects.toBeTruthy()

    const boundary = "p".repeat(127)
    const accepted = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values({ userPassword: boundary }) },
      nodePdfEngine,
    )
    expect(await pdfText(accepted.bytes, boundary)).toContain("Quartermaster ledger")

    const error = await expectFailure(
      runSecurityOperation(
        {
          bytes: input,
          fileName: "ledger.pdf",
          values: values({ userPassword: "p".repeat(128) }),
        },
        nodePdfEngine,
      ),
      "userPassword",
    )
    expect(error.message).toContain("127 bytes")
  })

  it("reports malformed PDFs, wrong passwords and already-encrypted inputs", async () => {
    await expectFailure(
      runSecurityOperation(
        {
          bytes: new TextEncoder().encode("%PDF-1.4\nnot really a pdf\n"),
          fileName: "broken.pdf",
          values: values(),
        },
        nodePdfEngine,
      ),
      "file",
    )

    const input = await fixture()
    const protectedResult = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values() },
      nodePdfEngine,
    )
    await expectFailure(
      runSecurityOperation(
        {
          bytes: protectedResult.bytes,
          fileName: "ledger.pdf",
          values: values({
            mode: "unlock",
            userPassword: "",
            ownerPassword: "",
            password: "wrong-password",
            confirmPassword: "wrong-password",
          }),
        },
        nodePdfEngine,
      ),
      "password",
    )
    await expectFailure(
      runSecurityOperation(
        { bytes: protectedResult.bytes, fileName: "ledger.pdf", values: values() },
        nodePdfEngine,
      ),
      "file",
    )
    await expectFailure(
      runSecurityOperation(
        {
          bytes: input,
          fileName: "ledger.pdf",
          values: values({
            mode: "unlock",
            userPassword: "",
            ownerPassword: "",
            password: "anything",
            confirmPassword: "anything",
          }),
        },
        nodePdfEngine,
      ),
      "file",
    )
  })

  it("refuses to change a PDF with the user password instead of the owner password", async () => {
    const input = await fixture()
    const protectedResult = await runSecurityOperation(
      { bytes: input, fileName: "ledger.pdf", values: values() },
      nodePdfEngine,
    )
    const error = await expectFailure(
      runSecurityOperation(
        {
          bytes: protectedResult.bytes,
          fileName: "ledger.pdf",
          values: values({
            mode: "change",
            currentPassword: "user-password",
            confirmCurrentPassword: "user-password",
            newUserPassword: "next-user",
            newOwnerPassword: "next-owner",
          }),
        },
        nodePdfEngine,
      ),
      "currentPassword",
    )
    expect(error.title).toContain("owner password")
  })

  it("keeps a linearized PDF readable through protection", async () => {
    const input = await fixture("linear.pdf", 3)
    const linear = await nodePdfEngine.run(
      ["--linearize", "/input.pdf", "/linear.pdf"],
      new Map([["/input.pdf", input]]),
      ["/linear.pdf"],
    )
    const linearBytes = linear.outputs.get("/linear.pdf")
    expect(linear.exitCode).toBe(0)
    expect(linearBytes).toBeDefined()
    if (linearBytes === undefined) return
    const protectedResult = await runSecurityOperation(
      { bytes: linearBytes, fileName: "linear.pdf", values: values() },
      nodePdfEngine,
    )
    expect(await pdfText(protectedResult.bytes, "user-password")).toContain("page 3")
    const original = await nodePdfEngine.run(
      ["--check-linearization", "/input.pdf"],
      new Map([["/input.pdf", linearBytes]]),
      [],
    )
    expect(original.exitCode).toBe(0)
    expect(original.stdout.toLowerCase()).toContain("no linearization errors")
  })

  it("keeps running after an aborted signal and reports cancellation", async () => {
    const input = await fixture()
    const controller = new AbortController()
    controller.abort()
    await expect(
      runSecurityOperation(
        { bytes: input, fileName: "ledger.pdf", values: values(), signal: controller.signal },
        nodePdfEngine,
      ),
    ).rejects.toMatchObject({ name: "AbortError" })
  })
})
