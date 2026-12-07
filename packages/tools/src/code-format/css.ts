/** Dependency-free CSS formatter and minifier with string/comment awareness. */

type Token =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "comment"; readonly value: string }
  | { readonly kind: "space"; readonly value: string }

const tokenize = (source: string): ReadonlyArray<Token> => {
  const tokens: Array<Token> = []
  let index = 0
  while (index < source.length) {
    const character = source[index] ?? ""
    if (character === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2)
      const stop = end === -1 ? source.length : end + 2
      tokens.push({ kind: "comment", value: source.slice(index, stop) })
      index = stop
      continue
    }
    if (character === '"' || character === "'") {
      const quote = character
      let end = index + 1
      while (end < source.length) {
        if (source[end] === "\\") {
          end += 2
          continue
        }
        if (source[end] === quote) {
          end += 1
          break
        }
        end += 1
      }
      tokens.push({ kind: "string", value: source.slice(index, end) })
      index = end
      continue
    }
    if (/^url\(/iu.test(source.slice(index, index + 4))) {
      let depth = 0
      let end = index + 3
      let quote: string | null = null
      while (end < source.length) {
        const current = source[end] ?? ""
        if (quote !== null) {
          if (current === "\\") end += 1
          else if (current === quote) quote = null
        } else if (current === '"' || current === "'") {
          quote = current
        } else if (current === "(") {
          depth += 1
        } else if (current === ")") {
          depth -= 1
          if (depth === 0) {
            end += 1
            break
          }
        }
        end += 1
      }
      tokens.push({ kind: "string", value: source.slice(index, end) })
      index = end
      continue
    }
    if (/\s/u.test(character)) {
      let end = index
      while (end < source.length && /\s/u.test(source[end] ?? "")) end += 1
      tokens.push({ kind: "space", value: source.slice(index, end) })
      index = end
      continue
    }
    let end = index
    while (
      end < source.length &&
      !/\s/u.test(source[end] ?? "") &&
      source[end] !== '"' &&
      source[end] !== "'" &&
      !(source[end] === "/" && source[end + 1] === "*")
    ) {
      end += 1
    }
    tokens.push({ kind: "text", value: source.slice(index, end) })
    index = end
  }
  return tokens
}

const trimEnd = (value: string): string => value.replace(/[ \t]+$/u, "")

export const formatCss = (source: string, indentValue = 2): string => {
  const indentUnit = " ".repeat(Math.max(1, Math.min(8, Math.trunc(indentValue))))
  let indent = 0
  let out = ""
  let pendingSpace = false
  const unit = (): string => indentUnit.repeat(indent)
  const newline = (): void => {
    out = `${trimEnd(out)}\n${unit()}`
  }
  for (const token of tokenize(source)) {
    if (token.kind === "space") {
      pendingSpace = true
      continue
    }
    if (token.kind === "comment") {
      if (pendingSpace && out.length > 0 && !out.endsWith("\n") && !out.endsWith(" ")) out += " "
      out += token.value
      pendingSpace = false
      continue
    }
    if (token.kind === "string") {
      if (pendingSpace && out.length > 0 && !out.endsWith("\n") && !out.endsWith(" ")) out += " "
      out += token.value
      pendingSpace = false
      continue
    }
    for (const character of token.value) {
      switch (character) {
        case "{":
          out = `${trimEnd(out)} {\n${indentUnit.repeat(indent + 1)}`
          indent += 1
          pendingSpace = false
          break
        case "}":
          out = trimEnd(out)
          if (!out.endsWith("\n")) {
            const last = out.at(-1)
            if (last !== undefined && !"{;}\n".includes(last)) out += ";"
            out += "\n"
          }
          indent = Math.max(0, indent - 1)
          out += `${unit()}}\n${unit()}`
          pendingSpace = false
          break
        case ";":
          out = `${trimEnd(out)};\n${unit()}`
          pendingSpace = false
          break
        case ",":
          out = `${trimEnd(out)}, `
          pendingSpace = false
          break
        case ":":
          if (indent > 0) {
            out = `${trimEnd(out)}: `
          } else {
            out += ":"
          }
          pendingSpace = false
          break
        default:
          if (pendingSpace && out.length > 0 && !/[\s({[;:,]$/u.test(out)) out += " "
          out += character
          pendingSpace = false
          break
      }
    }
  }
  return `${trimEnd(out)
    .replace(/\n{3,}/gu, "\n\n")
    .trim()}\n`
}

export const minifyCss = (source: string): string => {
  let out = ""
  let pendingSpace = false
  for (const token of tokenize(source)) {
    if (token.kind === "space") {
      pendingSpace = true
      continue
    }
    if (token.kind === "comment") {
      if (token.value.startsWith("/*!")) {
        if (pendingSpace && out.length > 0 && !/[{;:,]$/u.test(out)) out += " "
        out += token.value
        pendingSpace = false
      }
      continue
    }
    if (token.kind === "string") {
      if (pendingSpace && out.length > 0 && !/[{;:,(]$/u.test(out)) out += " "
      out += token.value
      pendingSpace = false
      continue
    }
    for (const character of token.value) {
      if ("{}:;,".includes(character)) {
        out = out.replace(/[ \t]+$/u, "")
        if (character === ",") {
          out += character
        } else {
          out += character
        }
        pendingSpace = false
      } else {
        if (pendingSpace && out.length > 0 && !/[{;:,]$/u.test(out)) out += " "
        out += character
        pendingSpace = false
      }
    }
  }
  return out.replace(/[ \t]+$/u, "").replace(/;\}/gu, "}")
}
