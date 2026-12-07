/** JSON inspection, tree rows and JSON Schema inference for json-studio. */

export type JsonSchema = Record<string, unknown>
type JsonValue = unknown

export const isRecord = (value: JsonValue): value is Readonly<Record<string, JsonValue>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const typeOf = (value: JsonValue): string => {
  if (value === null) return "null"
  if (Array.isArray(value)) return "array"
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number"
  return typeof value
}

export interface JsonStats {
  readonly type: string
  readonly depth: number
  readonly nodes: number
  readonly objects: number
  readonly arrays: number
  readonly leaves: number
}

export const jsonStats = (value: JsonValue): JsonStats => {
  let depth = 0
  let nodes = 0
  let objects = 0
  let arrays = 0
  let leaves = 0
  const visit = (entry: JsonValue, level: number): void => {
    nodes += 1
    depth = Math.max(depth, level)
    if (Array.isArray(entry)) {
      arrays += 1
      for (const child of entry) visit(child, level + 1)
      return
    }
    if (isRecord(entry)) {
      objects += 1
      for (const child of Object.values(entry)) visit(child, level + 1)
      return
    }
    leaves += 1
  }
  visit(value, 1)
  return { type: typeOf(value), depth, nodes, objects, arrays, leaves }
}

const preview = (value: JsonValue): string => {
  if (Array.isArray(value)) return `[${value.length} item${value.length === 1 ? "" : "s"}]`
  if (isRecord(value)) {
    const count = Object.keys(value).length
    return `{${count} key${count === 1 ? "" : "s"}}`
  }
  const text = JSON.stringify(value) ?? String(value)
  return text.length > 60 ? `${text.slice(0, 57)}…` : text
}

export interface TreeRow {
  readonly path: string
  readonly type: string
  readonly value: string
}

export const treeRows = (value: JsonValue, cap = 300): ReadonlyArray<TreeRow> => {
  const rows: Array<TreeRow> = []
  const visit = (entry: JsonValue, path: string): void => {
    if (rows.length > cap) return
    rows.push({ path, type: typeOf(entry), value: preview(entry) })
    if (Array.isArray(entry)) {
      entry.forEach((child, index) => visit(child, `${path}[${index}]`))
      return
    }
    if (isRecord(entry)) {
      for (const [key, child] of Object.entries(entry)) {
        visit(child, `${path}.${key}`)
      }
    }
  }
  visit(value, "$")
  return rows.slice(0, cap)
}

const uniqueSchemas = (schemas: ReadonlyArray<JsonSchema>): ReadonlyArray<JsonSchema> => {
  const seen = new Set<string>()
  const result: Array<JsonSchema> = []
  for (const schema of schemas) {
    const key = JSON.stringify(schema)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(schema)
  }
  return result
}

const mergeSchemas = (schemas: ReadonlyArray<JsonSchema>): JsonSchema => {
  const unique = uniqueSchemas(schemas)
  if (unique.length === 0) return {}
  if (unique.length === 1) return unique[0] ?? {}
  const first = unique[0] ?? {}
  if (unique.every((schema) => schema["type"] === "object")) {
    const properties: Record<string, JsonSchema> = {}
    const keys = new Set(unique.flatMap((schema) => Object.keys(propertyMap(schema))))
    for (const key of keys) {
      const child = unique
        .map((schema) => propertyMap(schema)[key])
        .filter((entry): entry is JsonSchema => entry !== undefined)
      properties[key] = child.length === 0 ? {} : mergeSchemas(child)
    }
    const required = unique
      .map((schema) => requiredList(schema))
      .reduce((left, right) => left.filter((name) => right.includes(name)))
    return {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
    }
  }
  if (unique.every((schema) => schema["type"] === "array")) {
    const itemSchemas = unique
      .map((schema) => schema["items"])
      .filter((entry): entry is JsonSchema => isRecord(entry))
    return {
      type: "array",
      ...(itemSchemas.length > 0 ? { items: mergeSchemas(itemSchemas) } : {}),
    }
  }
  if (unique.every((schema) => schema["type"] === first["type"])) return first
  return { anyOf: unique }
}

const propertyMap = (schema: JsonSchema): Readonly<Record<string, JsonSchema>> => {
  const properties = schema["properties"]
  return isRecord(properties)
    ? Object.fromEntries(
        Object.entries(properties).filter((entry): entry is [string, JsonSchema] =>
          isRecord(entry[1]),
        ),
      )
    : {}
}

const requiredList = (schema: JsonSchema): ReadonlyArray<string> => {
  const required = schema["required"]
  return Array.isArray(required)
    ? required.filter((entry): entry is string => typeof entry === "string")
    : []
}

const MAX_DEPTH = 24

const schemaFor = (value: JsonValue, markRequired: boolean, depth = 0): JsonSchema => {
  if (depth > MAX_DEPTH) return {}
  if (value === null) return { type: "null" }
  if (Array.isArray(value)) {
    const sampled = value.slice(0, 500)
    const items =
      sampled.length === 0
        ? undefined
        : mergeSchemas(sampled.map((entry) => schemaFor(entry, markRequired, depth + 1)))
    return { type: "array", ...(items === undefined ? {} : { items }) }
  }
  if (isRecord(value)) {
    const entries = Object.entries(value).slice(0, 500)
    const properties: Record<string, JsonSchema> = {}
    for (const [key, child] of entries) {
      properties[key] = schemaFor(child, markRequired, depth + 1)
    }
    return {
      type: "object",
      properties,
      ...(markRequired && entries.length > 0 ? { required: entries.map(([key]) => key) } : {}),
    }
  }
  if (typeof value === "number") {
    return Number.isInteger(value) ? { type: "integer" } : { type: "number" }
  }
  if (typeof value === "boolean") return { type: "boolean" }
  return { type: "string" }
}

export interface SchemaOptions {
  readonly title?: string
  readonly markRequired?: boolean
}

export const inferSchema = (value: JsonValue, options: SchemaOptions = {}): JsonSchema => {
  const root = schemaFor(value, options.markRequired ?? true)
  const title = options.title?.trim()
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...(title === undefined || title.length === 0 ? {} : { title }),
    ...root,
  }
}
