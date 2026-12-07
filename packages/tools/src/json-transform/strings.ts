/**
 * JSON string escape and unescape helpers.
 *
 * Escaping uses `JSON.stringify`, so the output is always one valid JSON string
 * literal (or its unquoted content). Unescaping accepts either a quoted JSON
 * string or bare escaped content and never evaluates the input.
 */
import { parseJson } from "../_shared/json.ts"

export class JsonStringError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "JsonStringError"
  }
}

const fail = (message: string): never => {
  throw new JsonStringError(message)
}

const controlName = (code: number): string => {
  const short: Readonly<Record<number, string>> = {
    0x08: "\\b",
    0x09: "\\t",
    0x0a: "\\n",
    0x0c: "\\f",
    0x0d: "\\r",
  }
  return short[code] ?? `\\u${code.toString(16).padStart(4, "0")}`
}

export const escapeJsonString = (source: string, quoted: boolean): string => {
  const literal = JSON.stringify(source) ?? '""'
  return quoted ? literal : literal.slice(1, -1)
}

const unescapeBare = (source: string): string => {
  let output = ""
  let index = 0
  while (index < source.length) {
    const character = source.charAt(index)
    if (character !== "\\") {
      const code = character.charCodeAt(0)
      if (code < 0x20) {
        fail(
          `Unescaped control character U+${code.toString(16).toUpperCase().padStart(4, "0")} at character ${index + 1}. Escape it as ${controlName(code)}.`,
        )
      }
      output += character
      index += 1
      continue
    }

    index += 1
    if (index >= source.length) {
      fail("The escaped text ends with a backslash. Add the character it should escape.")
    }
    const escape = source.charAt(index)
    switch (escape) {
      case '"':
        output += '"'
        break
      case "'":
        output += "'"
        break
      case "\\":
        output += "\\"
        break
      case "/":
        output += "/"
        break
      case "b":
        output += "\b"
        break
      case "f":
        output += "\f"
        break
      case "n":
        output += "\n"
        break
      case "r":
        output += "\r"
        break
      case "t":
        output += "\t"
        break
      case "u": {
        const digits = source.slice(index + 1, index + 5)
        if (!/^[0-9a-f]{4}$/iu.test(digits)) {
          fail(
            `Invalid \\u escape at character ${index + 1}. Expected four hexadecimal digits after \\u.`,
          )
        }
        output += String.fromCharCode(Number.parseInt(digits, 16))
        index += 4
        break
      }
      default:
        fail(`Unknown escape "\\${escape}" at character ${index + 1}.`)
    }
    index += 1
  }
  return output
}

export const unescapeJsonString = (source: string): string => {
  const trimmed = source.trim()
  if (trimmed.startsWith('"')) {
    if (trimmed.length < 2 || !trimmed.endsWith('"')) {
      fail("A quoted string must end with a closing double quote.")
    }
    const parsed = parseJson(trimmed)
    if (!parsed.ok) return fail(`That is not a valid quoted JSON string. ${parsed.message}`)
    if (typeof parsed.value === "string") return parsed.value
    return fail("That value is not a JSON string.")
  }
  return unescapeBare(source)
}
