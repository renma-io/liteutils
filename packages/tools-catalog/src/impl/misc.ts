import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const csvToJson: ToolModule = {
  slug: "csv-to-json",
  run: () => notImplemented("csv-to-json", "data"),
}

const colorContrast: ToolModule = {
  slug: "color-contrast",
  run: () => notImplemented("color-contrast", "native"),
}

const invoiceGenerator: ToolModule = {
  slug: "invoice-generator",
  run: () => notImplemented("invoice-generator", "pdf"),
}

const hashGenerate: ToolModule = {
  slug: "hash-generate",
  run: () => notImplemented("hash-generate", "native"),
}

const qrCode: ToolModule = {
  slug: "qr-code",
  run: () => notImplemented("qr-code", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "csv-to-json": csvToJson,
  "color-contrast": colorContrast,
  "invoice-generator": invoiceGenerator,
  "hash-generate": hashGenerate,
  "qr-code": qrCode,
}
