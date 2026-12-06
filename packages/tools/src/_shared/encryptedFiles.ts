/**
 * File-name and MIME rules for the File Lock pair.
 *
 * These are the frozen `signal.ts` rules: lock appends `.enc`, unlock strips
 * it, and an unknown extension becomes `.decrypted` before the original
 * extension. The MIME table lets an unlocked file open in the right viewer.
 */

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".json": "application/json",
  ".csv": "text/csv",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".zip": "application/zip",
  ".svg": "image/svg+xml",
}

export const extensionOfName = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? "" : name.slice(dot).toLowerCase()
}

export const encryptedName = (name: string): string =>
  name.toLowerCase().endsWith(".enc") ? name : `${name}.enc`

export const decryptedName = (name: string): string => {
  if (name.toLowerCase().endsWith(".enc")) return name.slice(0, -4)
  const extension = extensionOfName(name)
  if (extension.length === 0) return `${name}.decrypted`
  return `${name.slice(0, -extension.length)}.decrypted${extension}`
}

export const mimeForName = (name: string): string =>
  MIME_BY_EXTENSION[extensionOfName(name)] ?? "application/octet-stream"
