/**
 * JSON to TypeScript inference.
 *
 * Object keys keep first-seen order. Array element objects are merged, with
 * missing keys becoming optional. Empty arrays infer `unknown[]` and empty
 * objects infer `Record<string, never>`; no sample value is invented.
 */
import { isRecord } from "../_shared/json.ts"

type TsPrimitive = "string" | "number" | "boolean" | "null" | "unknown"

export interface TsField {
  readonly key: string
  readonly type: TsType
  readonly optional: boolean
}

export type TsType =
  | { readonly kind: "primitive"; readonly name: TsPrimitive }
  | { readonly kind: "array"; readonly element: TsType }
  | { readonly kind: "object"; readonly fields: ReadonlyArray<TsField> }
  | { readonly kind: "union"; readonly members: ReadonlyArray<TsType> }

const primitive = (name: TsPrimitive): TsType => ({ kind: "primitive", name })
const unknownType = primitive("unknown")

const typeKey = (type: TsType): string => {
  switch (type.kind) {
    case "primitive":
      return `primitive:${type.name}`
    case "array":
      return `array:${typeKey(type.element)}`
    case "union":
      return `union:${type.members.map(typeKey).toSorted().join("|")}`
    case "object":
      return `object:${type.fields
        .map(
          (field) =>
            `${JSON.stringify(field.key)}${field.optional ? "?" : ""}:${typeKey(field.type)}`,
        )
        .toSorted()
        .join(",")}`
  }
}

const unionOf = (members: ReadonlyArray<TsType>): TsType => {
  const unique = new Map<string, TsType>()
  for (const member of members) {
    const flattened = member.kind === "union" ? member.members : [member]
    for (const entry of flattened) {
      const key = typeKey(entry)
      if (!unique.has(key)) unique.set(key, entry)
    }
  }
  const values = [...unique.values()]
  return values.length === 1 && values[0] !== undefined
    ? values[0]
    : { kind: "union", members: values }
}

const mergeObjects = (
  left: Extract<TsType, { readonly kind: "object" }>,
  right: Extract<TsType, { readonly kind: "object" }>,
): TsType => {
  const rightFields = new Map(right.fields.map((field) => [field.key, field]))
  const keys: Array<string> = left.fields.map((field) => field.key)
  for (const field of right.fields) {
    if (!keys.includes(field.key)) keys.push(field.key)
  }
  const leftFields = new Map(left.fields.map((field) => [field.key, field]))
  return {
    kind: "object",
    fields: keys.map((key) => {
      const leftField = leftFields.get(key)
      const rightField = rightFields.get(key)
      if (leftField !== undefined && rightField !== undefined) {
        return {
          key,
          type: mergeTypes(leftField.type, rightField.type),
          optional: leftField.optional || rightField.optional,
        }
      }
      const only = leftField ?? rightField
      return {
        key,
        type: only?.type ?? unknownType,
        optional: true,
      }
    }),
  }
}

const mergeTypes = (left: TsType, right: TsType): TsType => {
  if (typeKey(left) === typeKey(right)) return left
  if (left.kind === "primitive" && left.name === "unknown") return right
  if (right.kind === "primitive" && right.name === "unknown") return left
  if (left.kind === "array" && right.kind === "array") {
    return { kind: "array", element: mergeTypes(left.element, right.element) }
  }
  if (left.kind === "object" && right.kind === "object") {
    return mergeObjects(left, right)
  }
  return unionOf([left, right])
}

const inferArrayElement = (values: ReadonlyArray<unknown>): TsType => {
  if (values.length === 0) return unknownType
  let type = inferJsonType(values[0])
  for (let index = 1; index < values.length; index += 1) {
    type = mergeTypes(type, inferJsonType(values[index]))
  }
  return type
}

export const inferJsonType = (value: unknown): TsType => {
  if (value === null) return primitive("null")
  if (Array.isArray(value)) return { kind: "array", element: inferArrayElement(value) }
  if (isRecord(value)) {
    return {
      kind: "object",
      fields: Object.entries(value).map(([key, entry]) => ({
        key,
        type: inferJsonType(entry),
        optional: false,
      })),
    }
  }
  switch (typeof value) {
    case "string":
      return primitive("string")
    case "number":
      return primitive("number")
    case "boolean":
      return primitive("boolean")
    default:
      return unknownType
  }
}

const TS_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u

const propertyName = (key: string): string => (TS_IDENTIFIER.test(key) ? key : JSON.stringify(key))

const renderType = (type: TsType, indent: string): string => {
  switch (type.kind) {
    case "primitive":
      return type.name
    case "array":
      return `Array<${renderType(type.element, indent)}>`
    case "union":
      return type.members.map((member) => renderType(member, indent)).join(" | ")
    case "object": {
      if (type.fields.length === 0) return "Record<string, never>"
      const inner = `${indent}  `
      const body = type.fields
        .map(
          (field) =>
            `${inner}${propertyName(field.key)}${field.optional ? "?" : ""}: ${renderType(field.type, inner)}`,
        )
        .join("\n")
      return `{\n${body}\n${indent}}`
    }
  }
}

export interface SafeTypeName {
  readonly name: string
  readonly changed: boolean
}

const TYPE_IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*$/u
const TYPE_TOKEN = /[^\p{L}\p{N}_$]+/u
const RESERVED = new Set([
  "any",
  "as",
  "await",
  "boolean",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "constructor",
  "continue",
  "debugger",
  "declare",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "from",
  "function",
  "get",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "module",
  "new",
  "null",
  "number",
  "of",
  "package",
  "private",
  "protected",
  "public",
  "require",
  "return",
  "set",
  "static",
  "string",
  "super",
  "switch",
  "symbol",
  "this",
  "throw",
  "true",
  "try",
  "type",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
])

export const safeTypeName = (raw: string): SafeTypeName => {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return { name: "Root", changed: true }

  if (TYPE_IDENTIFIER.test(trimmed)) {
    if (!RESERVED.has(trimmed)) return { name: trimmed, changed: false }
    const capitalized = `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}`
    const name = RESERVED.has(capitalized) ? `${capitalized}Type` : capitalized
    return { name, changed: true }
  }

  const tokens = trimmed.split(TYPE_TOKEN).filter((token) => token.length > 0)
  let candidate = tokens
    .map((token) => `${token.charAt(0).toUpperCase()}${token.slice(1)}`)
    .join("")
  if (candidate.length === 0) return { name: "Root", changed: true }
  if (!TYPE_IDENTIFIER.test(candidate)) {
    candidate = `Type${candidate}`
  }
  if (!TYPE_IDENTIFIER.test(candidate)) return { name: "Root", changed: true }
  if (RESERVED.has(candidate)) candidate = `${candidate}Type`
  return { name: candidate, changed: true }
}

export const inferTypeScript = (value: unknown, typeName: string): string => {
  const type = inferJsonType(value)
  if (type.kind === "object" && type.fields.length > 0) {
    const body = type.fields
      .map(
        (field) =>
          `  ${propertyName(field.key)}${field.optional ? "?" : ""}: ${renderType(field.type, "  ")}`,
      )
      .join("\n")
    return `export interface ${typeName} {\n${body}\n}`
  }
  return `export type ${typeName} = ${renderType(type, "")}`
}
