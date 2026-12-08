/**
 * Shared adapter for the PDF security tools (`pdf-protect`, `pdf-unlock`,
 * `pdf-change-password`, `pdf-restrict`).
 *
 * The engine is QPDF 12.4.3 compiled to WebAssembly by `@wasm-zoo/qpdf`
 * (MIT wrapper, Apache-2.0 QPDF). It runs inside the existing pooled job
 * worker. Nothing here reads or writes the network: the only request is the
 * same-origin `.wasm` asset, fetched once per worker and cached by the service
 * worker for offline use.
 *
 * Passwords are never logged, returned, hashed or stored. They live only in
 * the values object for the duration of the run.
 */

import { baseName, outputNameFor } from "./pdf.ts"

export const QPDF_VERSION = "12.4.3"

/** The PDF specification's 127-byte limit for an encryption password. */
export const PASSWORD_MAX_BYTES = 127

export type SecurityMode = "protect" | "unlock" | "change" | "restrict"

export type SecurityField =
  | "file"
  | "userPassword"
  | "ownerPassword"
  | "password"
  | "confirmPassword"
  | "currentPassword"
  | "confirmCurrentPassword"
  | "newUserPassword"
  | "newOwnerPassword"

export interface SecurityPermissions {
  readonly allowPrint: boolean
  readonly allowModify: boolean
  readonly allowExtract: boolean
}

export interface SecurityValues extends SecurityPermissions {
  readonly mode: SecurityMode
  readonly userPassword: string
  readonly ownerPassword: string
  readonly password: string
  readonly confirmPassword: string
  readonly currentPassword: string
  readonly confirmCurrentPassword: string
  readonly newUserPassword: string
  readonly newOwnerPassword: string
  readonly outputName: string
}

export interface SecurityResult {
  readonly bytes: Uint8Array
  readonly name: string
  readonly inputName: string
  readonly mode: SecurityMode
  readonly size: number
  readonly permissions: SecurityPermissions
}

/** An expected input problem, shown as a notice against the named field. */
export class PdfSecurityError extends Error {
  readonly field: SecurityField | null
  readonly title: string

  constructor(field: SecurityField | null, title: string, message: string) {
    super(message)
    this.name = "PdfSecurityError"
    this.field = field
    this.title = title
  }
}

export interface PdfEngineResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
  readonly outputs: ReadonlyMap<string, Uint8Array>
}

export interface PdfEngine {
  run(
    args: ReadonlyArray<string>,
    files: ReadonlyMap<string, Uint8Array>,
    outputs: ReadonlyArray<string>,
  ): Promise<PdfEngineResult>
}

const encoder = new TextEncoder()

/** UTF-8 byte length, because the limit is bytes and not characters. */
export const passwordBytes = (value: string): number => encoder.encode(value).length

export const passwordIssue = (value: string): string | undefined => {
  if (value.includes("\u0000")) return "Passwords cannot contain a NUL character."
  const bytes = passwordBytes(value)
  if (bytes > PASSWORD_MAX_BYTES) {
    return `Passwords can be at most ${PASSWORD_MAX_BYTES} bytes. This one is ${bytes} bytes; PDF readers truncate longer passwords, which can lock you out.`
  }
  return undefined
}

const requiredPassword = (field: SecurityField, label: string, value: string): void => {
  const issue = passwordIssue(value)
  if (issue !== undefined)
    throw new PdfSecurityError(field, `Check the ${label.toLowerCase()}`, issue)
  if (value.length === 0) {
    throw new PdfSecurityError(
      field,
      `Enter the ${label.toLowerCase()}`,
      `The ${label.toLowerCase()} is required.`,
    )
  }
}

const matchingConfirmation = (
  field: SecurityField,
  label: string,
  password: string,
  confirmation: string,
): void => {
  const issue = passwordIssue(confirmation)
  if (issue !== undefined)
    throw new PdfSecurityError(field, `Check the ${label.toLowerCase()}`, issue)
  if (password !== confirmation) {
    throw new PdfSecurityError(
      field,
      "Passwords do not match",
      `Passwords do not match. Type the ${label.toLowerCase()} again exactly.`,
    )
  }
}

/** Validate the mode-specific passwords without trimming or folding them. */
export const validateValues = (values: SecurityValues): void => {
  switch (values.mode) {
    case "protect":
      requiredPassword("userPassword", "User password", values.userPassword)
      requiredPassword("ownerPassword", "Owner password", values.ownerPassword)
      return
    case "unlock":
      requiredPassword("password", "Password", values.password)
      matchingConfirmation("confirmPassword", "Password", values.password, values.confirmPassword)
      return
    case "change":
      requiredPassword("currentPassword", "Current owner password", values.currentPassword)
      matchingConfirmation(
        "confirmCurrentPassword",
        "Current owner password",
        values.currentPassword,
        values.confirmCurrentPassword,
      )
      requiredPassword("newUserPassword", "New user password", values.newUserPassword)
      requiredPassword("newOwnerPassword", "New owner password", values.newOwnerPassword)
      return
    case "restrict":
      requiredPassword("ownerPassword", "Owner password", values.ownerPassword)
      return
  }
}

/** qpdf's 256-bit permission flags. Accessibility is deliberately not exposed. */
export const permissionArgs = (permissions: SecurityPermissions): ReadonlyArray<string> => [
  permissions.allowPrint ? "--print=full" : "--print=none",
  permissions.allowModify ? "--modify=all" : "--modify=none",
  permissions.allowExtract ? "--extract=y" : "--extract=n",
]

const permissionValues = (values: SecurityValues): SecurityPermissions => ({
  allowPrint: values.allowPrint,
  allowModify: values.allowModify,
  allowExtract: values.allowExtract,
})

const MODE_SUFFIX: Readonly<Record<SecurityMode, string>> = {
  protect: "-protected",
  unlock: "-unlocked",
  change: "-changed",
  restrict: "-restricted",
}

export const defaultOutputName = (mode: SecurityMode, inputName: string): string =>
  `${baseName(inputName)}${MODE_SUFFIX[mode]}.pdf`

export const outputNameForMode = (
  mode: SecurityMode,
  inputName: string,
  requested: string,
): string => outputNameFor(requested, defaultOutputName(mode, inputName), "pdf")

export interface EncryptionInfo {
  readonly encrypted: boolean
  readonly password: "none" | "user" | "owner" | "incorrect"
  readonly revision: number | null
  readonly print: boolean
  readonly modify: boolean
  readonly extract: boolean
}

/** Parse `qpdf --show-encryption` without ever retaining its password line. */
export const parseEncryptionInfo = (stdout: string): EncryptionInfo => {
  const encrypted = !/file is not encrypted/iu.test(stdout)
  const password = /incorrect password supplied/iu.test(stdout)
    ? "incorrect"
    : /supplied password is owner password/iu.test(stdout)
      ? "owner"
      : /supplied password is user password/iu.test(stdout)
        ? "user"
        : "none"
  const revisionMatch = /^R = (\d+)$/mu.exec(stdout)
  const line = (name: string): boolean | undefined => {
    const match = new RegExp(`^${name}: (allowed|not allowed)$`, "imu").exec(stdout)
    return match === null ? undefined : match[1]?.toLowerCase() === "allowed"
  }
  return {
    encrypted,
    password,
    revision: revisionMatch === null ? null : Number(revisionMatch[1]),
    print: line("print high resolution") ?? false,
    modify: line("modify anything") ?? false,
    extract: line("extract for any purpose") ?? false,
  }
}

const stderrOf = (result: PdfEngineResult): string => result.stderr

const failure = (field: SecurityField | null, title: string, message: string): never => {
  throw new PdfSecurityError(field, title, message)
}

/**
 * Turn qpdf's exit/status text into a field-aware error. No engine text is
 * copied into the message, so a password can never leak through a diagnostic.
 */
export const classifyEngineFailure = (result: PdfEngineResult, mode: SecurityMode): never => {
  const text = stderrOf(result)
  if (/invalid password|incorrect password/iu.test(text)) {
    if (mode === "change") {
      return failure(
        "currentPassword",
        "That password did not open this PDF",
        "Check the current owner password and try again. Liteutils cannot recover or guess it.",
      )
    }
    return failure(
      mode === "unlock" ? "password" : "file",
      "That password did not open this PDF",
      "Check the password and try again. Liteutils cannot recover or guess it.",
    )
  }
  if (/not a pdf|pdf header|unable to find trailer|damaged/iu.test(text)) {
    return failure(
      "file",
      "This file is not a readable PDF",
      "Open the file in a PDF reader first, or try another copy. Damaged PDFs are not repaired here.",
    )
  }
  if (/out of memory|bad_alloc|cannot enlarge memory/iu.test(text)) {
    return failure(
      "file",
      "This PDF is too large for the browser",
      "Close other tabs and try a smaller file. The PDF engine works inside this tab's memory.",
    )
  }
  if (/abort|terminated|runtimeerror|program terminated/iu.test(text)) {
    return failure(
      null,
      "The PDF engine stopped",
      "The engine was interrupted before it could finish. Try again with the file.",
    )
  }
  return failure(
    null,
    "The PDF could not be processed",
    "The PDF engine could not finish this file. Try another copy or a different PDF.",
  )
}

const assertOutput = (result: PdfEngineResult, path: string, mode: SecurityMode): Uint8Array => {
  if (result.exitCode !== 0) classifyEngineFailure(result, mode)
  const output = result.outputs.get(path)
  if (output === undefined || output.byteLength === 0) {
    return failure(
      null,
      "The PDF was not written",
      "The engine reported success without producing a file. Nothing was downloaded.",
    )
  }
  if (output[0] !== 0x25 || output[1] !== 0x50 || output[2] !== 0x44 || output[3] !== 0x46) {
    return failure(
      null,
      "The PDF was not written",
      "The engine returned data that is not a PDF. Nothing was downloaded.",
    )
  }
  return output
}

const INPUT = "/input.pdf"
const OUTPUT = "/output.pdf"

const inspect = async (
  engine: PdfEngine,
  bytes: Uint8Array,
  password: string,
  mode: SecurityMode,
): Promise<EncryptionInfo> => {
  if (password.includes("\u0000")) {
    return failure(null, "Check the password", "Passwords cannot contain a NUL character.")
  }
  const args = [
    "--show-encryption",
    ...(password.length === 0 ? [] : [`--password=${password}`]),
    INPUT,
  ]
  const result = await engine.run(args, new Map([[INPUT, bytes]]), [])
  if (result.exitCode !== 0) classifyEngineFailure(result, mode)
  return parseEncryptionInfo(result.stdout)
}

const runEncryption = async (
  engine: PdfEngine,
  args: ReadonlyArray<string>,
  bytes: Uint8Array,
  mode: SecurityMode,
): Promise<Uint8Array> => {
  const result = await engine.run(args, new Map([[INPUT, bytes]]), [OUTPUT])
  return assertOutput(result, OUTPUT, mode)
}

const unchangedNotice = (mode: SecurityMode): PdfSecurityError => {
  if (mode === "protect") {
    return new PdfSecurityError(
      "file",
      "This PDF is already encrypted",
      "Use Unlock PDF to remove its password, or Change PDF Password to replace it.",
    )
  }
  return new PdfSecurityError(
    "file",
    "This PDF is already encrypted",
    "Use Unlock PDF first, or Change PDF Password to replace its password.",
  )
}

const notEncryptedNotice = (mode: SecurityMode): PdfSecurityError =>
  new PdfSecurityError(
    "file",
    "This PDF is not encrypted",
    mode === "unlock"
      ? "There is no password to remove. If a PDF reader asks for one, save an unlocked copy there first."
      : "There is no password to change. Use Protect PDF to add one.",
  )

/** Run one of the four presets against a PDF and return the new bytes. */
export const runSecurityOperation = async (
  input: {
    readonly bytes: Uint8Array
    readonly fileName: string
    readonly values: SecurityValues
    readonly signal?: AbortSignal | undefined
  },
  engine: PdfEngine,
): Promise<SecurityResult> => {
  const { values, fileName } = input
  validateValues(values)
  if (input.bytes.byteLength === 0) {
    throw new PdfSecurityError("file", "That PDF is empty", "Stage a PDF with at least one page.")
  }
  input.signal?.throwIfAborted()

  const name = outputNameForMode(values.mode, fileName, values.outputName)
  const permissions = permissionValues(values)
  const inputBytes = Uint8Array.from(input.bytes)

  if (values.mode === "protect" || values.mode === "restrict") {
    const before = await inspect(engine, inputBytes, "", values.mode)
    if (before.encrypted) throw unchangedNotice(values.mode)
  }

  if (values.mode === "unlock" || values.mode === "change") {
    const password = values.mode === "unlock" ? values.password : values.currentPassword
    const before = await inspect(engine, inputBytes, password, values.mode)
    if (!before.encrypted) throw notEncryptedNotice(values.mode)
    if (before.password === "incorrect") {
      throw new PdfSecurityError(
        values.mode === "unlock" ? "password" : "currentPassword",
        "That password did not open this PDF",
        "Check the password and try again. Liteutils cannot recover or guess it.",
      )
    }
    if (values.mode === "change" && before.password !== "owner") {
      throw new PdfSecurityError(
        "currentPassword",
        "Enter the owner password",
        "The owner password is required to change permissions. The password you entered is the user password.",
      )
    }
  }

  input.signal?.throwIfAborted()

  let bytes: Uint8Array
  switch (values.mode) {
    case "protect": {
      bytes = await runEncryption(
        engine,
        [
          "--encrypt",
          `--user-password=${values.userPassword}`,
          `--owner-password=${values.ownerPassword}`,
          "--bits=256",
          "--",
          INPUT,
          OUTPUT,
        ],
        inputBytes,
        values.mode,
      )
      break
    }
    case "restrict": {
      bytes = await runEncryption(
        engine,
        [
          "--encrypt",
          "--user-password=",
          `--owner-password=${values.ownerPassword}`,
          "--bits=256",
          ...permissionArgs(permissions),
          "--",
          INPUT,
          OUTPUT,
        ],
        inputBytes,
        values.mode,
      )
      break
    }
    case "change": {
      bytes = await runEncryption(
        engine,
        [
          `--password=${values.currentPassword}`,
          "--encrypt",
          `--user-password=${values.newUserPassword}`,
          `--owner-password=${values.newOwnerPassword}`,
          "--bits=256",
          ...permissionArgs(permissions),
          "--",
          INPUT,
          OUTPUT,
        ],
        inputBytes,
        values.mode,
      )
      break
    }
    case "unlock": {
      bytes = await runEncryption(
        engine,
        ["--decrypt", `--password=${values.password}`, INPUT, OUTPUT],
        inputBytes,
        values.mode,
      )
      break
    }
  }

  input.signal?.throwIfAborted()

  // Prove the result instead of trusting the exit code: a password-protected
  // output must open with the new user password, and an unlocked output must
  // report no encryption at all.
  const afterPassword =
    values.mode === "protect"
      ? values.userPassword
      : values.mode === "change"
        ? values.newUserPassword
        : values.mode === "unlock"
          ? ""
          : ""
  const after = await inspect(engine, bytes, afterPassword, values.mode)
  if (values.mode === "unlock") {
    if (after.encrypted) {
      throw new PdfSecurityError(
        null,
        "The PDF is still encrypted",
        "The engine did not remove the password. Nothing was downloaded.",
      )
    }
  } else {
    if (!after.encrypted || after.revision !== 6) {
      throw new PdfSecurityError(
        null,
        "The PDF was not encrypted as expected",
        "The engine did not produce an AES-256 file. Nothing was downloaded.",
      )
    }
    if (values.mode !== "protect") {
      if (
        after.print !== permissions.allowPrint ||
        after.extract !== permissions.allowExtract ||
        after.modify !== permissions.allowModify
      ) {
        throw new PdfSecurityError(
          null,
          "The permissions were not applied",
          "The engine produced a file whose permissions differ from the ones selected. Nothing was downloaded.",
        )
      }
    }
  }

  return {
    bytes,
    name,
    inputName: fileName,
    mode: values.mode,
    size: bytes.byteLength,
    permissions,
  }
}

/**
 * The browser engine. The glue module is loaded lazily from the tool chunk;
 * the wasm asset is a same-origin request handled by the service worker's
 * existing wasm cache after the first run.
 */
interface QpdfCoreFileSystem {
  readonly writeFile: (path: string, data: Uint8Array) => void
  readonly readFile: (path: string) => Uint8Array
}

interface QpdfCore {
  readonly FS: QpdfCoreFileSystem
  readonly callMain: (args: ReadonlyArray<string>) => number | undefined
}

interface QpdfCoreOptions {
  readonly wasmBinary: Uint8Array
  readonly thisProgram?: string
  readonly noInitialRun?: boolean
  readonly print?: (message: string) => void
  readonly printErr?: (message: string) => void
}

interface QpdfCoreModule {
  readonly createQpdfCore: (options: QpdfCoreOptions) => Promise<QpdfCore>
}

const importCore = async (): Promise<QpdfCoreModule> => {
  // Vite maps this virtual id to the pinned package's classic glue script and
  // appends the export the adapter needs (apps/web/vite.config.ts).
  // @ts-expect-error -- the module exists only in the Vite build.
  return await import("virtual:liteutils-qpdf-core")
}

let wasmPromise: Promise<Uint8Array> | undefined

const loadWasm = (): Promise<Uint8Array> => {
  wasmPromise ??= (async () => {
    if (typeof WebAssembly === "undefined") {
      throw new PdfSecurityError(
        null,
        "This browser cannot run the PDF engine",
        "WebAssembly is unavailable. Use a current browser; no file was processed.",
      )
    }
    if (typeof fetch !== "function") {
      throw new PdfSecurityError(
        null,
        "This browser cannot load the PDF engine",
        "Fetch is unavailable in this context. No file was processed.",
      )
    }
    // @ts-ignore -- Vite's `?url` asset import; the web app supplies the type.
    const module = await import("@wasm-zoo/qpdf/qpdf-core.wasm?url")
    let response: Response
    try {
      response = await fetch(module.default)
    } catch {
      throw new PdfSecurityError(
        null,
        "The PDF engine could not be loaded",
        "The engine asset could not be read. Reconnect once to cache it, or reload the page.",
      )
    }
    if (!response.ok) {
      throw new PdfSecurityError(
        null,
        "The PDF engine could not be loaded",
        `The engine asset returned ${response.status}. Reload the page and try again.`,
      )
    }
    return new Uint8Array(await response.arrayBuffer())
  })().catch((cause: unknown) => {
    wasmPromise = undefined
    throw cause
  })
  return wasmPromise
}

export const createBrowserEngine = (): PdfEngine => ({
  async run(args, files, outputs) {
    const [{ createQpdfCore }, wasm] = await Promise.all([importCore(), loadWasm()])
    const stdout: Array<string> = []
    const stderr: Array<string> = []
    const core = await createQpdfCore({
      wasmBinary: wasm,
      thisProgram: "qpdf",
      noInitialRun: true,
      print: (message) => stdout.push(message),
      printErr: (message) => stderr.push(message),
    }).catch(() => {
      throw new PdfSecurityError(
        null,
        "The PDF engine could not start",
        "The WebAssembly engine failed to initialize. Reload the page and try again.",
      )
    })
    for (const [name, data] of files) {
      // Copy: Emscripten's MEMFS may keep or move the buffer it is given.
      core.FS.writeFile(name, Uint8Array.from(data))
    }
    let exitCode = 0
    try {
      const value = core.callMain([...args])
      if (typeof value === "number") exitCode = value
    } catch (cause) {
      const status = (cause as { readonly status?: unknown } | null)?.status
      exitCode = typeof status === "number" ? status : 1
    }
    const read = new Map<string, Uint8Array>()
    for (const name of outputs) {
      try {
        read.set(name, Uint8Array.from(core.FS.readFile(name)))
      } catch {
        // A missing output is reported by the caller as a failed run.
      }
    }
    // `--show-encryption` prints the password it was given. Never let that
    // text reach a result, a log or an error.
    return {
      exitCode,
      stdout: stdout.join("\n").replace(/^(User password = ).*$/gmu, "$1[redacted]"),
      stderr: stderr.join("\n"),
      outputs: read,
    }
  },
})

let enginePromise: Promise<PdfEngine> | undefined

/** One engine per worker; the wasm bytes are fetched once and reused. */
export const browserEngine = (): Promise<PdfEngine> => {
  enginePromise ??= Promise.resolve(createBrowserEngine())
  return enginePromise
}
