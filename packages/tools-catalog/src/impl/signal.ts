import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "password-generator",
  run: () => notImplemented("password-generator", "native"),
}

const tool1: ToolModule = {
  slug: "passphrase-generator",
  run: () => notImplemented("passphrase-generator", "native"),
}

const tool2: ToolModule = {
  slug: "uuid-generator",
  run: () => notImplemented("uuid-generator", "native"),
}

const tool3: ToolModule = {
  slug: "encrypt-text",
  run: () => notImplemented("encrypt-text", "native"),
}

const tool4: ToolModule = {
  slug: "decrypt-text",
  run: () => notImplemented("decrypt-text", "native"),
}

const tool5: ToolModule = {
  slug: "encrypt-file",
  run: () => notImplemented("encrypt-file", "native"),
}

const tool6: ToolModule = {
  slug: "decrypt-file",
  run: () => notImplemented("decrypt-file", "native"),
}

const tool7: ToolModule = {
  slug: "exif-viewer",
  run: () => notImplemented("exif-viewer", "native"),
}

const tool8: ToolModule = {
  slug: "exif-remover",
  run: () => notImplemented("exif-remover", "native"),
}

const tool9: ToolModule = {
  slug: "jwt-inspect",
  run: () => notImplemented("jwt-inspect", "native"),
}

const tool10: ToolModule = {
  slug: "totp-generator",
  run: () => notImplemented("totp-generator", "native"),
}

const tool11: ToolModule = {
  slug: "text-redactor",
  run: () => notImplemented("text-redactor", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "password-generator": tool0,
  "passphrase-generator": tool1,
  "uuid-generator": tool2,
  "encrypt-text": tool3,
  "decrypt-text": tool4,
  "encrypt-file": tool5,
  "decrypt-file": tool6,
  "exif-viewer": tool7,
  "exif-remover": tool8,
  "jwt-inspect": tool9,
  "totp-generator": tool10,
  "text-redactor": tool11,
}
