import { readdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const toolkitSourceDir = path.join(root, "packages/toolkit/src")
const toolsSourceDir = path.join(root, "packages/tools/src")

const META_ALLOWED_IMPORTS = new Set(["@liteutils/toolkit", "@liteutils/domain"])

const compareNames = (left, right) => (left < right ? -1 : left > right ? 1 : 0)

const relativePath = (file) => path.relative(root, file).split(path.sep).join("/")

const readDirectory = async (directory) => {
  try {
    return await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null
    throw error
  }
}

/**
 * Collect every regular file below a directory in a deterministic order.
 * Returns null when the directory itself does not exist.
 */
const collectFiles = async (directory) => {
  const entries = await readDirectory(directory)
  if (entries === null) return null

  entries.sort((left, right) => compareNames(left.name, right.name))
  const files = []
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      const nested = await collectFiles(fullPath)
      if (nested !== null) files.push(...nested)
    } else if (entry.isFile()) {
      files.push(fullPath)
    }
  }
  return files
}

/** `packages/tools/src/<impl>/meta.ts`, in directory-name order. */
const collectMetaFiles = async (directory) => {
  const entries = await readDirectory(directory)
  if (entries === null) return null

  entries.sort((left, right) => compareNames(left.name, right.name))
  const files = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const candidate = path.join(directory, entry.name, "meta.ts")
    try {
      const stats = await stat(candidate)
      if (stats.isFile()) files.push(candidate)
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") continue
      throw error
    }
  }
  return files
}

const isIdentifierStart = (char) =>
  char !== undefined &&
  (char === "_" ||
    char === "$" ||
    (char >= "A" && char <= "Z") ||
    (char >= "a" && char <= "z") ||
    char.charCodeAt(0) > 0x7f)

const isIdentifierPart = (char) =>
  char !== undefined &&
  (char === "_" ||
    char === "$" ||
    (char >= "A" && char <= "Z") ||
    (char >= "a" && char <= "z") ||
    (char >= "0" && char <= "9") ||
    char.charCodeAt(0) > 0x7f)

const isDigit = (char) => char !== undefined && char >= "0" && char <= "9"

const isWhitespace = (char) => char !== undefined && /\s/u.test(char)

const REGEX_PRECEDING_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "do",
  "else",
  "in",
  "instanceof",
  "new",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
])

const REGEX_BLOCKING_PUNCTUATORS = new Set([")", "]", "}", "++", "--"])

const regexAllowed = (previous) => {
  if (previous === undefined) return true
  if (previous.type === "identifier") return REGEX_PRECEDING_KEYWORDS.has(previous.value)
  if (previous.type === "punctuator") return !REGEX_BLOCKING_PUNCTUATORS.has(previous.value)
  return false
}

const PUNCTUATORS = [
  ">>>=",
  "===",
  "!==",
  "**=",
  "&&=",
  "||=",
  "??=",
  ">>>",
  "...",
  "=>",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "??",
  "?.",
  "++",
  "--",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "^=",
  "<<",
  ">>",
  "**",
]

/**
 * A small lexical scanner. It strips comments, strings, template text and
 * regular-expression bodies, and returns the identifiers and module specifiers
 * that remain. This is intentionally not a full parser: it needs to catch
 * imports and global names without adding a runtime dependency.
 */
const tokenize = (source) => {
  const tokens = []
  let index = 0

  const push = (type, value, start) => {
    tokens.push({ type, value, start })
  }

  const skipTrivia = () => {
    while (index < source.length) {
      const char = source[index]
      if (isWhitespace(char)) {
        index += 1
        continue
      }
      if (char === "/" && source[index + 1] === "/") {
        index += 2
        while (index < source.length && source[index] !== "\n") index += 1
        continue
      }
      if (char === "/" && source[index + 1] === "*") {
        index += 2
        while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
          index += 1
        }
        if (index < source.length) index += 2
        continue
      }
      return
    }
  }

  const readString = (quote) => {
    const start = index
    index += 1
    let value = ""
    while (index < source.length) {
      const char = source[index]
      if (char === "\\") {
        const escape = source[index + 1]
        if (escape === undefined) {
          index += 1
          break
        }
        if (escape === "u") {
          const braced = source[index + 2] === "{"
          const end = braced ? source.indexOf("}", index + 3) : index + 6
          if (end !== -1) {
            const codePoint = Number.parseInt(source.slice(braced ? index + 3 : index + 2, end), 16)
            if (Number.isFinite(codePoint)) {
              value += String.fromCodePoint(codePoint)
              index = braced ? end + 1 : end
              continue
            }
          }
        }
        if (escape === "x") {
          const codePoint = Number.parseInt(source.slice(index + 2, index + 4), 16)
          if (Number.isFinite(codePoint)) {
            value += String.fromCharCode(codePoint)
            index += 4
            continue
          }
        }
        const simpleEscapes = {
          n: "\n",
          r: "\r",
          t: "\t",
          b: "\b",
          f: "\f",
          v: "\v",
          0: "\0",
          "\\": "\\",
          "'": "'",
          '"': '"',
          "`": "`",
        }
        if (Object.hasOwn(simpleEscapes, escape)) value += simpleEscapes[escape]
        else if (escape !== "\n") value += escape
        index += 2
        continue
      }
      if (char === quote) {
        index += 1
        push("string", value, start)
        return
      }
      if (char === "\n" || char === "\r") {
        push("string", value, start)
        return
      }
      value += char
      index += 1
    }
    push("string", value, start)
  }

  const readTemplate = () => {
    index += 1
    while (index < source.length) {
      const char = source[index]
      if (char === "\\") {
        index += 2
        continue
      }
      if (char === "`") {
        index += 1
        return
      }
      if (char === "$" && source[index + 1] === "{") {
        index += 2
        readCode(true)
        continue
      }
      index += 1
    }
  }

  const readRegex = () => {
    const start = index
    let cursor = index + 1
    let inCharacterClass = false
    while (cursor < source.length) {
      const char = source[cursor]
      if (char === "\\") {
        cursor += 2
        continue
      }
      if (char === "\n" || char === "\r") return false
      if (char === "[") {
        inCharacterClass = true
        cursor += 1
        continue
      }
      if (char === "]") {
        inCharacterClass = false
        cursor += 1
        continue
      }
      if (char === "/" && !inCharacterClass) {
        cursor += 1
        while (cursor < source.length && isIdentifierPart(source[cursor])) cursor += 1
        index = cursor
        push("regex", source.slice(start, cursor), start)
        return true
      }
      cursor += 1
    }
    return false
  }

  const readIdentifier = () => {
    const start = index
    index += 1
    while (index < source.length && isIdentifierPart(source[index])) index += 1
    push("identifier", source.slice(start, index), start)
  }

  const readNumber = () => {
    const start = index
    index += 1
    while (index < source.length) {
      const char = source[index]
      if (isIdentifierPart(char) || char === ".") {
        index += 1
        continue
      }
      if ((char === "+" || char === "-") && /[eE]/.test(source[index - 1] ?? "")) {
        index += 1
        continue
      }
      break
    }
    push("number", source.slice(start, index), start)
  }

  const readPunctuator = () => {
    const start = index
    for (const punctuator of PUNCTUATORS) {
      if (source.startsWith(punctuator, index)) {
        index += punctuator.length
        push("punctuator", punctuator, start)
        return
      }
    }
    index += 1
    push("punctuator", source[start], start)
  }

  function readCode(stopAtClosingBrace = false) {
    let braceDepth = 0
    while (index < source.length) {
      skipTrivia()
      if (index >= source.length) return

      const char = source[index]
      if (char === "`") {
        readTemplate()
        continue
      }
      if (char === '"' || char === "'") {
        readString(char)
        continue
      }
      if (char === "/") {
        if (regexAllowed(tokens.at(-1)) && readRegex()) continue
        index += 1
        push("punctuator", "/", index - 1)
        continue
      }
      if (char === "{") {
        braceDepth += 1
        index += 1
        push("punctuator", "{", index - 1)
        continue
      }
      if (char === "}") {
        if (stopAtClosingBrace && braceDepth === 0) {
          index += 1
          return
        }
        braceDepth -= 1
        index += 1
        push("punctuator", "}", index - 1)
        continue
      }
      if (isIdentifierStart(char)) {
        readIdentifier()
        continue
      }
      if (isDigit(char) || (char === "." && isDigit(source[index + 1]))) {
        readNumber()
        continue
      }
      readPunctuator()
    }
  }

  readCode()

  const lineStarts = [0]
  for (let cursor = 0; cursor < source.length; cursor += 1) {
    if (source[cursor] === "\n") lineStarts.push(cursor + 1)
  }

  return { tokens, lineStarts }
}

const findFromSpecifier = (tokens, start) => {
  for (let index = start; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.type === "punctuator" && (token.value === ";" || token.value === "="))
      return undefined
    if (index > start && token.type === "identifier" && token.value === "import") return undefined
    if (index > start && token.type === "identifier" && token.value === "export") return undefined
    if (token.type === "identifier" && token.value === "from") {
      const next = tokens[index + 1]
      if (next?.type === "string") return next
    }
  }
  return undefined
}

/** Module specifiers from static imports, re-exports, dynamic imports and require. */
const collectImports = (tokens) => {
  const imports = []
  const add = (token) => {
    if (token?.type === "string") imports.push({ specifier: token.value, offset: token.start })
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.type !== "identifier") continue

    const previous = tokens[index - 1]
    if (previous?.type === "punctuator" && (previous.value === "." || previous.value === "?.")) {
      continue
    }

    if (token.value === "import") {
      const next = tokens[index + 1]
      if (next?.type === "punctuator" && next.value === ".") continue
      if (next?.type === "punctuator" && next.value === "(") {
        add(tokens[index + 2])
        continue
      }
      if (next?.type === "string") {
        add(next)
        continue
      }
      const specifier = findFromSpecifier(tokens, index + 1)
      if (specifier) add(specifier)
      continue
    }

    if (token.value === "export") {
      const specifier = findFromSpecifier(tokens, index + 1)
      if (specifier) add(specifier)
      continue
    }

    if (token.value === "require") {
      const open = tokens[index + 1]
      const specifier = tokens[index + 2]
      if (open?.type === "punctuator" && open.value === "(" && specifier?.type === "string") {
        add(specifier)
      }
    }
  }
  return imports
}

const locate = (lineStarts, offset) => {
  let low = 0
  let high = lineStarts.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (lineStarts[middle] <= offset) low = middle + 1
    else high = middle - 1
  }
  const lineIndex = Math.max(0, high)
  return { line: lineIndex + 1, column: offset - lineStarts[lineIndex] + 1 }
}

const isAllowedMetaImport = (specifier) => {
  if (META_ALLOWED_IMPORTS.has(specifier)) return true
  if (!specifier.startsWith("./") || !specifier.endsWith(".ts")) return false
  return !specifier.split("/").includes("..")
}

const violations = []

const addViolation = (file, offset, lineStarts, reason) => {
  const { line, column } = locate(lineStarts, offset)
  violations.push({ file: relativePath(file), line, column, reason })
}

const checkToolkitFile = async (file) => {
  const source = await readFile(file, "utf8")
  const { tokens, lineStarts } = tokenize(source)

  for (const { specifier, offset } of collectImports(tokens)) {
    if (specifier === "effect/ui" || specifier.startsWith("effect/ui/")) {
      addViolation(
        file,
        offset,
        lineStarts,
        `imports "${specifier}"; @liteutils/toolkit must stay effect/ui-free`,
      )
    }
  }

  for (const token of tokens) {
    if (token.type !== "identifier") continue
    if (token.value === "document" || token.value === "window") {
      addViolation(
        file,
        token.start,
        lineStarts,
        `names "${token.value}"; @liteutils/toolkit must stay DOM-free`,
      )
    }
  }
}

const checkMetaFile = async (file) => {
  const source = await readFile(file, "utf8")
  const { tokens, lineStarts } = tokenize(source)

  for (const { specifier, offset } of collectImports(tokens)) {
    if (isAllowedMetaImport(specifier)) continue
    addViolation(
      file,
      offset,
      lineStarts,
      `imports "${specifier}"; meta.ts may import only @liteutils/toolkit, @liteutils/domain or ./relative.ts files`,
    )
  }
}

const main = async () => {
  const toolkitFiles = await collectFiles(toolkitSourceDir)
  const metaFiles = await collectMetaFiles(toolsSourceDir)

  if (toolkitFiles === null) {
    console.log(
      "[liteutils] toolkit boundary guard: packages/toolkit/src is absent; nothing to scan",
    )
  } else {
    for (const file of toolkitFiles) await checkToolkitFile(file)
  }

  if (metaFiles === null) {
    console.log(
      "[liteutils] toolkit boundary guard: packages/tools/src is absent; no meta.ts files to scan",
    )
  } else {
    for (const file of metaFiles) await checkMetaFile(file)
  }

  violations.sort(
    (left, right) =>
      compareNames(left.file, right.file) ||
      left.line - right.line ||
      left.column - right.column ||
      compareNames(left.reason, right.reason),
  )

  if (violations.length > 0) {
    console.error("[liteutils] toolkit boundary guard failed:")
    for (const violation of violations) {
      console.error(
        `  - ${violation.file}:${violation.line}:${violation.column}: ${violation.reason}`,
      )
    }
    console.error(
      "Keep @liteutils/toolkit UI- and DOM-free, and keep meta.ts limited to toolkit, domain and relative .ts imports.",
    )
    process.exitCode = 1
    return
  }

  console.log(
    `[liteutils] toolkit boundary guard passed (${toolkitFiles?.length ?? 0} toolkit files, ${metaFiles?.length ?? 0} meta files)`,
  )
}

try {
  await main()
} catch (error) {
  console.error(
    `[liteutils] toolkit boundary guard could not run: ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exitCode = 1
}
