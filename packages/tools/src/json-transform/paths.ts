/**
 * Flat dot/bracket paths and the safe JSONPath subset.
 *
 * Flattening keeps every JSON value, including empty containers, and quotes
 * any object key that cannot be a plain dot segment. Unflattening rebuilds the
 * same document without ever calling `eval`. JSONPath is a deliberately small
 * read-only language: root, dot names, quoted bracket keys and array indexes.
 */
import { isRecord } from "../_shared/json.ts"

export class PathError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "PathError"
  }
}

const fail = (message: string): never => {
  throw new PathError(message)
}

const MAX_ARRAY_INDEX = 1_000_000
const SAFE_DOT_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/u

export type PathSegment =
  | { readonly kind: "key"; readonly key: string }
  | { readonly kind: "index"; readonly index: number }

const readQuotedKey = (source: string, start: number): { value: string; next: number } => {
  const quote = source.charAt(start)
  let value = ""
  let index = start + 1
  while (index < source.length) {
    const character = source.charAt(index)
    if (character === quote) return { value, next: index + 1 }
    if (character !== "\\") {
      if (character.charCodeAt(0) < 0x20) {
        fail(`A quoted key has an unescaped control character at character ${index + 1}.`)
      }
      value += character
      index += 1
      continue
    }

    index += 1
    if (index >= source.length) {
      fail(`A quoted key ends with a backslash at character ${index}.`)
    }
    const escape = source.charAt(index)
    switch (escape) {
      case '"':
        value += '"'
        break
      case "'":
        value += "'"
        break
      case "\\":
        value += "\\"
        break
      case "/":
        value += "/"
        break
      case "b":
        value += "\b"
        break
      case "f":
        value += "\f"
        break
      case "n":
        value += "\n"
        break
      case "r":
        value += "\r"
        break
      case "t":
        value += "\t"
        break
      case "u": {
        const digits = source.slice(index + 1, index + 5)
        if (!/^[0-9a-f]{4}$/iu.test(digits)) {
          fail(
            `Invalid \\u escape at character ${index + 1}. Expected four hexadecimal digits after \\u.`,
          )
        }
        value += String.fromCharCode(Number.parseInt(digits, 16))
        index += 4
        break
      }
      default:
        fail(`Unknown escape "\\${escape}" at character ${index + 1}.`)
    }
    index += 1
  }
  return fail(`A quoted key is not closed at character ${start + 1}.`)
}

const readDotKey = (source: string, start: number): { key: string; next: number } => {
  let key = ""
  let index = start
  while (index < source.length) {
    const character = source.charAt(index)
    if (character === "." || character === "[") break
    if (character === "]") {
      fail(`Unexpected "]" at character ${index + 1}.`)
    }
    if (character === "\\") {
      index += 1
      if (index >= source.length) {
        fail(`A path ends with a backslash at character ${index}.`)
      }
      key += source.charAt(index)
      index += 1
      continue
    }
    if (character.charCodeAt(0) < 0x20) {
      fail(`A path key has an unescaped control character at character ${index + 1}.`)
    }
    key += character
    index += 1
  }
  if (key.length === 0) {
    fail(`A dot at character ${start} must be followed by a property name.`)
  }
  return { key, next: index }
}

const readBracketSegment = (
  source: string,
  start: number,
): { segment: PathSegment; next: number } => {
  let index = start + 1
  while (index < source.length && /\s/u.test(source.charAt(index))) index += 1
  if (index >= source.length) {
    fail(`An unclosed bracket starts at character ${start + 1}. Add the closing "]".`)
  }

  const first = source.charAt(index)
  if (first === "]") {
    fail(`An empty bracket appears at character ${start + 1}.`)
  }
  if (first === '"' || first === "'") {
    const quoted = readQuotedKey(source, index)
    index = quoted.next
    while (index < source.length && /\s/u.test(source.charAt(index))) index += 1
    if (source.charAt(index) !== "]") {
      fail(`A quoted key must be followed by "]" at character ${index + 1}.`)
    }
    return { segment: { kind: "key", key: quoted.value }, next: index + 1 }
  }

  let end = index
  while (end < source.length && source.charAt(end) !== "]") end += 1
  if (end >= source.length) {
    fail(`An unclosed bracket starts at character ${start + 1}. Add the closing "]".`)
  }
  const raw = source.slice(index, end).trim()
  if (raw.length === 0) {
    fail(`An empty bracket appears at character ${start + 1}.`)
  }
  if (raw === "*") {
    fail("Wildcards are not supported. Use a quoted key to read a name that is literally *.")
  }
  if (raw.startsWith("?")) {
    fail("Filter expressions are not supported in this path.")
  }
  if (raw.includes(":")) {
    fail("Slices are not supported in this path.")
  }
  if (raw.includes(",")) {
    fail("Unions are not supported in this path.")
  }
  if (/^-\d+$/u.test(raw)) {
    fail("Negative array indexes are not supported in this path.")
  }
  if (!/^(?:0|[1-9]\d*)$/u.test(raw)) {
    fail(
      `Bracket selector "${raw}" is not supported. Use a quoted key or a non-negative integer index without leading zeros.`,
    )
  }
  const parsed = Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed > MAX_ARRAY_INDEX) {
    fail(`Array index ${raw} is too large. This tool supports indexes up to ${MAX_ARRAY_INDEX}.`)
  }
  return { segment: { kind: "index", index: parsed }, next: end + 1 }
}

export const parseFlatPath = (path: string): ReadonlyArray<PathSegment> => {
  if (path.length === 0) return [{ kind: "key", key: "" }]
  if (path.charAt(0) === ".") {
    fail('A path cannot start with a dot. Use name or ["name"] for the first key.')
  }

  const segments: Array<PathSegment> = []
  let index = 0
  while (index < path.length) {
    const character = path.charAt(index)
    if (character === "[") {
      const parsed = readBracketSegment(path, index)
      segments.push(parsed.segment)
      index = parsed.next
      continue
    }
    if (character === ".") {
      index += 1
      if (index >= path.length) {
        fail("A path cannot end with a dot.")
      }
      const next = path.charAt(index)
      if (next === ".") {
        fail(`A path cannot contain an empty key between dots at character ${index + 1}.`)
      }
      if (next === "[") {
        fail(`A dot must be followed by a property name, not a bracket, at character ${index + 1}.`)
      }
      if (next === "]") {
        fail(`Unexpected "]" at character ${index + 1}.`)
      }
      const parsed = readDotKey(path, index)
      segments.push({ kind: "key", key: parsed.key })
      index = parsed.next
      continue
    }
    if (character === "]") {
      fail(`Unexpected "]" at character ${index + 1}.`)
    }
    if (segments.length === 0) {
      const parsed = readDotKey(path, index)
      segments.push({ kind: "key", key: parsed.key })
      index = parsed.next
      continue
    }
    fail(
      `Unexpected "${character}" at character ${index + 1}. A key must be followed by "." or a bracket.`,
    )
  }
  return segments
}

const objectPath = (parent: string, key: string): string => {
  if (SAFE_DOT_KEY.test(key)) return parent.length === 0 ? key : `${parent}.${key}`
  const quoted = JSON.stringify(key)
  return `${parent}[${quoted}]`
}

const arrayPath = (parent: string, index: number): string =>
  parent.length === 0 ? `[${index}]` : `${parent}[${index}]`

export interface FlattenedJson {
  readonly value: unknown
  readonly paths: number
  readonly depth: number
}

export const flattenJsonToPaths = (root: unknown): FlattenedJson => {
  if (!Array.isArray(root) && !isRecord(root)) {
    return { value: root, paths: 0, depth: 0 }
  }
  if (
    (Array.isArray(root) && root.length === 0) ||
    (isRecord(root) && Object.keys(root).length === 0)
  ) {
    return { value: root, paths: 0, depth: 0 }
  }

  const cells = new Map<string, unknown>()
  let maximumDepth = 0

  const walk = (value: unknown, path: string, depth: number): void => {
    if (Array.isArray(value)) {
      if (value.length === 0) {
        cells.set(path, value)
        maximumDepth = Math.max(maximumDepth, depth)
        return
      }
      value.forEach((entry, index) => {
        walk(entry, arrayPath(path, index), depth + 1)
      })
      return
    }
    if (isRecord(value)) {
      const entries = Object.entries(value)
      if (entries.length === 0) {
        cells.set(path, value)
        maximumDepth = Math.max(maximumDepth, depth)
        return
      }
      for (const [key, entry] of entries) {
        walk(entry, objectPath(path, key), depth + 1)
      }
      return
    }
    cells.set(path, value)
    maximumDepth = Math.max(maximumDepth, depth)
  }

  walk(root, "", 0)
  return { value: Object.fromEntries(cells), paths: cells.size, depth: maximumDepth }
}

type BuildNode =
  | { readonly kind: "leaf"; readonly value: unknown }
  | { readonly kind: "object"; readonly children: Map<string, BuildNode> }
  | { readonly kind: "array"; readonly children: Map<number, BuildNode> }

const sameShape = (node: BuildNode, segment: PathSegment, path: string): BuildNode | undefined => {
  if (node.kind === "object") {
    if (segment.kind === "key") return node.children.get(segment.key)
    return fail(`Path "${path}" uses an array index where an object key is required.`)
  }
  if (node.kind === "array") {
    if (segment.kind === "index") return node.children.get(segment.index)
    return fail(`Path "${path}" uses a property name where an array index is required.`)
  }
  return fail(`Path "${path}" tries to nest below a value that is already set.`)
}

const addChild = (node: BuildNode, segment: PathSegment, child: BuildNode, path: string): void => {
  if (node.kind === "object") {
    if (segment.kind !== "key") {
      fail(`Path "${path}" uses an array index where an object key is required.`)
    } else {
      if (node.children.has(segment.key)) {
        fail(`Path "${path}" sets a key that another path already sets.`)
      }
      node.children.set(segment.key, child)
      return
    }
  }
  if (node.kind === "array") {
    if (segment.kind !== "index") {
      fail(`Path "${path}" uses a property name where an array index is required.`)
    } else {
      if (node.children.has(segment.index)) {
        fail(`Path "${path}" sets an index that another path already sets.`)
      }
      node.children.set(segment.index, child)
      return
    }
  }
  fail(`Path "${path}" tries to nest below a value that is already set.`)
}

const insertPath = (
  root: BuildNode,
  segments: ReadonlyArray<PathSegment>,
  value: unknown,
  path: string,
): void => {
  let node = root
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]
    if (segment === undefined) return
    const last = index === segments.length - 1
    if (last) {
      addChild(node, segment, { kind: "leaf", value }, path)
      return
    }

    const next = segments[index + 1]
    if (next === undefined) return
    const existing = sameShape(node, segment, path)
    const expected: "object" | "array" = next.kind === "index" ? "array" : "object"
    if (existing === undefined) {
      const child: BuildNode =
        expected === "array"
          ? { kind: "array", children: new Map() }
          : { kind: "object", children: new Map() }
      addChild(node, segment, child, path)
      node = child
      continue
    }
    if (existing.kind === "leaf") {
      fail(`Path "${path}" needs a nested value where another path already sets a value.`)
    }
    if (existing.kind !== expected) {
      fail(`Path "${path}" mixes an object and an array at the same place.`)
    }
    node = existing
  }
}

const finalizeNode = (node: BuildNode): unknown => {
  if (node.kind === "leaf") return node.value
  if (node.kind === "object") {
    return Object.fromEntries(
      [...node.children].map(([key, child]) => [key, finalizeNode(child)] as const),
    )
  }
  const indexes = [...node.children.keys()].toSorted((left, right) => left - right)
  const maximum = indexes[indexes.length - 1] ?? -1
  for (let index = 0; index <= maximum; index += 1) {
    if (!node.children.has(index)) {
      fail(`Array indexes must start at 0 and stay contiguous; index ${index} is missing.`)
    }
  }
  return indexes.map((index) => {
    const child = node.children.get(index)
    return child === undefined ? null : finalizeNode(child)
  })
}

export const unflattenJsonPaths = (source: unknown): unknown => {
  if (Array.isArray(source)) {
    if (source.length === 0) return source
    fail("Unflatten expects a JSON object whose keys are paths, or an empty array.")
  }
  if (!isRecord(source)) return source
  const entries = Object.entries(source)
  if (entries.length === 0) return {}

  let root: BuildNode | undefined
  for (const [path, value] of entries) {
    const segments = parseFlatPath(path)
    const first = segments[0]
    if (first === undefined) return fail(`Path "${path}" has no segments.`)
    const expected: "object" | "array" = first.kind === "index" ? "array" : "object"
    if (root === undefined) {
      root =
        expected === "array"
          ? { kind: "array", children: new Map() }
          : { kind: "object", children: new Map() }
    } else if (root.kind !== expected) {
      fail("Paths cannot mix top-level object keys and top-level array indexes.")
    }
    insertPath(root, segments, value, path)
  }
  return root === undefined ? {} : finalizeNode(root)
}

export type JsonPathStep = PathSegment

export interface JsonPathMatch {
  readonly matched: boolean
  readonly value?: unknown
}

export const parseJsonPath = (source: string): ReadonlyArray<JsonPathStep> => {
  const path = source.trim()
  if (path.length === 0) {
    fail("Enter a JSONPath query that starts with $ for the root.")
  }
  if (path.charAt(0) !== "$") {
    fail("A JSONPath query must start with $ for the root.")
  }

  const steps: Array<JsonPathStep> = []
  let index = 1
  while (index < path.length) {
    const character = path.charAt(index)
    if (character === ".") {
      index += 1
      if (index >= path.length) {
        fail("A JSONPath cannot end with a dot.")
      }
      const next = path.charAt(index)
      if (next === ".") {
        fail('Recursive descent (..) is not supported. Use .key or ["key"] instead.')
      }
      if (next === "[") {
        fail("A dot must be followed by a property name, not a bracket.")
      }
      if (next === "]") {
        fail(`Unexpected "]" at character ${index + 1}.`)
      }
      const parsed = readDotKey(path, index)
      if (parsed.key === "*") {
        fail('Wildcards are not supported. Read a key named * with ["*"] instead.')
      }
      steps.push({ kind: "key", key: parsed.key })
      index = parsed.next
      continue
    }
    if (character === "[") {
      const parsed = readBracketSegment(path, index)
      steps.push(parsed.segment)
      index = parsed.next
      continue
    }
    fail(
      `Unexpected "${character}" at character ${index + 1}. Expected .name or [selector] after the root.`,
    )
  }
  return steps
}

export const evaluateJsonPath = (
  root: unknown,
  steps: ReadonlyArray<JsonPathStep>,
): JsonPathMatch => {
  let current = root
  for (const step of steps) {
    if (step.kind === "key") {
      if (!isRecord(current) || !Object.hasOwn(current, step.key)) return { matched: false }
      current = current[step.key]
      continue
    }
    if (!Array.isArray(current) || step.index >= current.length) return { matched: false }
    current = current[step.index]
  }
  return { matched: true, value: current }
}
