/**
 * A Node-side `PdfEngine` for tests. It loads the pinned package's classic
 * Emscripten glue in a VM and the wasm bytes from disk, so the tests exercise
 * the same QPDF build without a browser or a network request.
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { runInThisContext } from "node:vm"
import type { PdfEngine, PdfEngineResult } from "../_shared/pdfSecurity.ts"

interface TestCore {
  readonly FS: {
    readonly writeFile: (path: string, data: Uint8Array) => void
    readonly readFile: (path: string) => Uint8Array
  }
  readonly callMain: (args: ReadonlyArray<string>) => number | undefined
}

interface TestCoreOptions {
  readonly wasmBinary: Uint8Array
  readonly thisProgram?: string
  readonly noInitialRun?: boolean
  readonly print?: (message: string) => void
  readonly printErr?: (message: string) => void
}

const requireFromHere = createRequire(import.meta.url)
const packageDirectory = dirname(requireFromHere.resolve("@wasm-zoo/qpdf/manifest.json"))
const coreSource = readFileSync(join(packageDirectory, "qpdf-core.js"), "utf8")
const wasmBinary = new Uint8Array(readFileSync(join(packageDirectory, "qpdf-core.wasm")))

const createCore = runInThisContext(
  `(function () {\n${coreSource}\nreturn createQpdfCore;\n})()`,
) as (options: TestCoreOptions) => Promise<TestCore>

export const qpdfPackageDirectory = packageDirectory

export const nodePdfEngine: PdfEngine = {
  async run(args, files, outputs): Promise<PdfEngineResult> {
    const stdout: Array<string> = []
    const stderr: Array<string> = []
    const core = await createCore({
      wasmBinary,
      thisProgram: "qpdf",
      noInitialRun: true,
      print: (message) => stdout.push(message),
      printErr: (message) => stderr.push(message),
    })
    for (const [name, data] of files) core.FS.writeFile(name, Uint8Array.from(data))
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
        // The caller treats a missing output as a failed run.
      }
    }
    return {
      exitCode,
      stdout: stdout.join("\n").replace(/^(User password = ).*$/gmu, "$1[redacted]"),
      stderr: stderr.join("\n"),
      outputs: read,
    }
  },
}
