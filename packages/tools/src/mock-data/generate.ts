/**
 * Seeded mock data. A small FNV-1a hash and mulberry32 generator make the
 * output reproducible from the seed field, so the same settings always give
 * the same rows. No dependency and no network are involved.
 */

export type MockDataset = "people" | "products" | "orders"
export type MockFormat = "csv" | "json"

export interface MockTable {
  readonly columns: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<string>>
  readonly ignored: ReadonlyArray<string>
}

const FIRST_NAMES = [
  "Ada",
  "Grace",
  "Katherine",
  "Alan",
  "Edsger",
  "Barbara",
  "Donald",
  "Frances",
  "Linus",
  "Margaret",
  "Tim",
  "Radia",
  "Ken",
  "Sophie",
  "Niklaus",
  "Hedy",
] as const

const LAST_NAMES = [
  "Lovelace",
  "Hopper",
  "Johnson",
  "Turing",
  "Dijkstra",
  "Liskov",
  "Knuth",
  "Allen",
  "Torvalds",
  "Hamilton",
  "Berners-Lee",
  "Perlman",
  "Thompson",
  "Wilson",
  "Wirth",
  "Lamarr",
] as const

const COMPANIES = [
  "Northwind Labs",
  "Acme Tools",
  "Blue Harbor",
  "Cedar Works",
  "Delta Supply",
  "Evergreen Studio",
  "Field Notes Co.",
  "Granite Systems",
] as const

const CITIES = [
  ["London", "United Kingdom"],
  ["New York", "United States"],
  ["Hampton", "United States"],
  ["Toronto", "Canada"],
  ["Berlin", "Germany"],
  ["Bengaluru", "India"],
  ["Sydney", "Australia"],
  ["Lisbon", "Portugal"],
] as const

const PRODUCT_WORDS = [
  ["Adjustable", "Desk Lamp"],
  ["Ceramic", "Mug"],
  ["Linen", "Notebook"],
  ["Walnut", "Keyboard Wrist Rest"],
  ["Compact", "Travel Adapter"],
  ["Insulated", "Water Bottle"],
  ["Brass", "Bookmark"],
  ["Recycled", "Tote Bag"],
] as const

const PRODUCT_CATEGORIES = ["Office", "Kitchen", "Travel", "Stationery", "Home"] as const
const ORDER_STATUSES = ["new", "paid", "shipped", "refunded"] as const

const PEOPLE_COLUMNS = ["id", "name", "email", "company", "city", "country", "joined"] as const
const PRODUCT_COLUMNS = ["sku", "name", "category", "price", "stock", "updated"] as const
const ORDER_COLUMNS = ["orderId", "customer", "email", "total", "status", "placedAt"] as const

export const columnsFor = (dataset: MockDataset): ReadonlyArray<string> => {
  if (dataset === "products") return PRODUCT_COLUMNS
  if (dataset === "orders") return ORDER_COLUMNS
  return PEOPLE_COLUMNS
}

const datasetOf = (value: string): MockDataset =>
  value === "products" || value === "orders" ? value : "people"

const formatOf = (value: string): MockFormat => (value === "csv" ? "csv" : "json")

const hash = (seed: string): number => {
  let value = 0x811c9dc5
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index)
    value = Math.imul(value, 0x01000193) >>> 0
  }
  return value >>> 0
}

const generator = (seed: string): (() => number) => {
  let state = hash(seed) || 0x9e3779b9
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

const pick = <T>(values: ReadonlyArray<T>, random: () => number): T =>
  values[Math.floor(random() * values.length)] ?? values[0]!

const integer = (min: number, max: number, random: () => number): number =>
  Math.floor(random() * (max - min + 1)) + min

const money = (min: number, max: number, random: () => number): string =>
  (random() * (max - min) + min).toFixed(2)

const day = (random: () => number): string => {
  const start = Date.UTC(2015, 0, 1)
  const end = Date.UTC(2026, 11, 31)
  const date = new Date(start + Math.floor(random() * (end - start)))
  return date.toISOString().slice(0, 10)
}

const person = (random: () => number) => {
  const first = pick(FIRST_NAMES, random)
  const last = pick(LAST_NAMES, random)
  return {
    first,
    last,
    name: `${first} ${last}`,
    email: `${first}.${last}@example.com`.toLowerCase().replaceAll(" ", "."),
  }
}

const recordFor = (
  dataset: MockDataset,
  index: number,
  random: () => number,
): Readonly<Record<string, string>> => {
  const who = person(random)
  if (dataset === "products") {
    const [adjective, noun] = pick(PRODUCT_WORDS, random)
    return {
      sku: `SKU-${1000 + index + 1}`,
      name: `${adjective} ${noun}`,
      category: pick(PRODUCT_CATEGORIES, random),
      price: money(5, 500, random),
      stock: String(integer(0, 500, random)),
      updated: day(random),
    }
  }
  if (dataset === "orders") {
    return {
      orderId: `ORD-${10000 + index + 1}`,
      customer: who.name,
      email: who.email,
      total: money(10, 1_000, random),
      status: pick(ORDER_STATUSES, random),
      placedAt: day(random),
    }
  }
  const [city, country] = pick(CITIES, random)
  return {
    id: String(index + 1),
    name: who.name,
    email: who.email,
    company: pick(COMPANIES, random),
    city,
    country,
    joined: day(random),
  }
}

const selectedColumns = (
  dataset: MockDataset,
  requested: string,
): { readonly columns: ReadonlyArray<string>; readonly ignored: ReadonlyArray<string> } => {
  const available = columnsFor(dataset)
  const wanted = requested
    .split(",")
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
  if (wanted.length === 0) return { columns: available, ignored: [] }
  const columns: Array<string> = []
  const ignored: Array<string> = []
  for (const name of wanted) {
    const match = available.find((column) => column.toLowerCase() === name.toLowerCase())
    if (match === undefined) ignored.push(name)
    else if (!columns.includes(match)) columns.push(match)
  }
  return { columns: columns.length === 0 ? available : columns, ignored }
}

export const mockTable = (input: {
  readonly dataset: string
  readonly rows: number
  readonly seed: string
  readonly columns: string
}): MockTable => {
  const dataset = datasetOf(input.dataset)
  const selection = selectedColumns(dataset, input.columns)
  const count = Math.max(1, Math.min(500, Math.round(input.rows)))
  const random = generator(input.seed.trim())
  const rows: Array<ReadonlyArray<string>> = []
  for (let index = 0; index < count; index += 1) {
    const record = recordFor(dataset, index, random)
    rows.push(selection.columns.map((column) => record[column] ?? ""))
  }
  return { columns: selection.columns, rows, ignored: selection.ignored }
}

/** One CSV cell: quote when it contains a delimiter, a quote or a line break. */
export const csvCell = (value: string): string =>
  /[",\n\r]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value

export const toCsv = (table: MockTable): string =>
  [
    table.columns.map(csvCell).join(","),
    ...table.rows.map((row) => row.map(csvCell).join(",")),
  ].join("\n")

export const toJson = (table: MockTable): string => {
  const records = table.rows.map((row) =>
    Object.fromEntries(table.columns.map((column, index) => [column, row[index] ?? ""])),
  )
  return JSON.stringify(records, null, 2)
}

export const renderMockData = (input: {
  readonly format: string
  readonly dataset: string
  readonly rows: number
  readonly seed: string
  readonly columns: string
}): { readonly text: string; readonly table: MockTable; readonly format: MockFormat } => {
  const table = mockTable(input)
  const format = formatOf(input.format)
  return { text: format === "csv" ? toCsv(table) : toJson(table), table, format }
}
