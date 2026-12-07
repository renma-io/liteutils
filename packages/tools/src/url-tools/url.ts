import { decodePercent, queryStringOf, type QueryPair } from "../_shared/urlQuery.ts"

export class UrlInputError extends Error {
  constructor(
    message: string,
    readonly headline = "Check the URL",
  ) {
    super(message)
    this.name = "UrlInputError"
  }
}

export const urlInputError = (message: string, headline?: string): never => {
  throw new UrlInputError(message, headline)
}

export interface QueryEntry {
  readonly key: string
  readonly value: string
  readonly raw: string
  readonly malformed: boolean
}

export interface ParsedQuery {
  readonly pairs: ReadonlyArray<QueryEntry>
  readonly malformed: boolean
}

export interface ParsedUrl {
  readonly url: URL
  readonly href: string
  readonly protocol: string
  readonly username: string
  readonly password: string
  readonly host: string
  readonly hostname: string
  readonly port: string
  readonly pathname: string
  readonly search: string
  readonly hash: string
  readonly origin: string
  readonly query: ParsedQuery
}

export interface ParameterInput {
  readonly key: string
  readonly value: string
}

export interface CleanOptions {
  /** True removes only utm_*; false also removes the common click identifiers. */
  readonly utmOnly: boolean
  readonly removeEmpty: boolean
  readonly removeFragment: boolean
  readonly sort: boolean
}

export interface CleanResult {
  readonly url: string
  readonly removed: ReadonlyArray<QueryPair>
  readonly kept: number
  readonly malformed: boolean
}

export interface UtmFields {
  readonly source: string
  readonly medium: string
  readonly campaign: string
  readonly term: string
  readonly content: string
}

export interface UtmResult {
  readonly url: string
  readonly parameters: ReadonlyArray<QueryPair>
  readonly removed: ReadonlyArray<QueryPair>
}

/** Common click and campaign identifiers removed by URL Cleaner. */
export const TRACKING_PARAMETERS: ReadonlySet<string> = new Set([
  "gclid",
  "gclsrc",
  "dclid",
  "fbclid",
  "msclkid",
  "twclid",
  "ttclid",
  "igshid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "_ga",
  "_gl",
])

const WEB_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"])

const decodePart = (
  raw: string,
  plusAsSpace: boolean,
): { readonly value: string; readonly malformed: boolean } => {
  const prepared = plusAsSpace ? raw.replaceAll("+", " ") : raw
  try {
    return { value: decodeURIComponent(prepared), malformed: false }
  } catch {
    return { value: decodePercent(raw, plusAsSpace), malformed: true }
  }
}

export const encodeQueryComponent = (value: string, spaceAsPlus: boolean): string => {
  let encoded = ""
  try {
    encoded = encodeURIComponent(value)
  } catch {
    return urlInputError(
      "This text contains a lone surrogate or another character that cannot be percent-encoded.",
      "This text cannot be encoded.",
    )
  }
  return spaceAsPlus ? encoded.replaceAll("%20", "+") : encoded
}

export const parseQueryString = (query: string, plusAsSpace: boolean): ParsedQuery => {
  const trimmed = query.startsWith("?") ? query.slice(1) : query
  const pairs: Array<QueryEntry> = []
  let malformed = false
  for (const raw of trimmed.split("&")) {
    if (raw.length === 0) continue
    const equals = raw.indexOf("=")
    const rawKey = equals === -1 ? raw : raw.slice(0, equals)
    const rawValue = equals === -1 ? "" : raw.slice(equals + 1)
    const key = decodePart(rawKey, plusAsSpace)
    const value = decodePart(rawValue, plusAsSpace)
    if (key.malformed || value.malformed) malformed = true
    pairs.push({
      key: key.value,
      value: value.value,
      raw,
      malformed: key.malformed || value.malformed,
    })
  }
  return { pairs, malformed }
}

export const parseQueryInput = (input: string, plusAsSpace: boolean): ParsedQuery => {
  if (input.trim().length === 0) {
    urlInputError("Paste a URL or query string first.", "Paste a query string first.")
  }
  const query = queryStringOf(input.trim())
  if (query === null) {
    return urlInputError(
      "This input has no query string. Paste a URL with ?, or a key=value list.",
      "No query string found.",
    )
  }
  return parseQueryString(query, plusAsSpace)
}

export const splitQueryLines = (text: string): ReadonlyArray<ParameterInput> => {
  const pairs: Array<ParameterInput> = []
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim()
    if (line.length === 0) continue
    const prepared = line.startsWith("?") ? line.slice(1) : line
    const equals = prepared.indexOf("=")
    const key = (equals === -1 ? prepared : prepared.slice(0, equals)).trim()
    if (key.length === 0) {
      urlInputError(
        "Every parameter line needs a name before the = sign.",
        "Check the parameter lines.",
      )
    }
    pairs.push({ key, value: equals === -1 ? "" : prepared.slice(equals + 1) })
  }
  return pairs
}

interface RawUrlParts {
  readonly base: string
  readonly query: string
  readonly fragment: string
}

const splitRawUrl = (input: string): RawUrlParts => {
  const hashIndex = input.indexOf("#")
  const fragment = hashIndex === -1 ? "" : input.slice(hashIndex)
  const beforeHash = hashIndex === -1 ? input : input.slice(0, hashIndex)
  const question = beforeHash.indexOf("?")
  if (question >= 0) {
    return { base: beforeHash.slice(0, question), query: beforeHash.slice(question + 1), fragment }
  }
  const queryOnly =
    beforeHash.length > 0 && !beforeHash.includes("/") && beforeHash.includes("=")
  return queryOnly
    ? { base: "", query: beforeHash, fragment }
    : { base: beforeHash, query: "", fragment }
}

const queryKeyOf = (raw: string): string => {
  const equals = raw.indexOf("=")
  const key = equals === -1 ? raw : raw.slice(0, equals)
  return decodePercent(key, true).toLowerCase()
}

const sortQueryParts = (parts: ReadonlyArray<string>): ReadonlyArray<string> =>
  parts.toSorted((left, right) => {
    const a = queryKeyOf(left)
    const b = queryKeyOf(right)
    return a < b ? -1 : a > b ? 1 : 0
  })

export const buildQueryUrl = (
  input: string,
  pairs: ReadonlyArray<ParameterInput>,
  options: { readonly action: "replace" | "append"; readonly spaceAsPlus: boolean; readonly sort: boolean },
): string => {
  const parts = splitRawUrl(input.trim())
  const fresh = pairs.map(
    (pair) =>
      `${encodeQueryComponent(pair.key, options.spaceAsPlus)}=${encodeQueryComponent(pair.value, options.spaceAsPlus)}`,
  )
  const existing =
    options.action === "append" ? parts.query.split("&").filter((part) => part.length > 0) : []
  const combined = [...existing, ...fresh]
  const query = (options.sort ? sortQueryParts(combined) : combined).join("&")
  return `${parts.base}${query.length > 0 ? `?${query}` : ""}${parts.fragment}`
}

export const parseAbsoluteUrl = (input: string): ParsedUrl => {
  const trimmed = input.trim()
  if (trimmed.length === 0) {
    urlInputError("Paste an absolute URL to parse.", "Paste a URL first.")
  }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    if (!/^[a-z][a-z0-9+.-]*:/iu.test(trimmed)) {
      return urlInputError(
        "This is a relative URL. Enter an absolute URL with a scheme, such as https://example.com/page.",
        "This is a relative URL.",
      )
    }
    return urlInputError(
      "This URL cannot be parsed. Check the scheme, host and characters.",
      "This URL cannot be parsed.",
    )
  }
  return {
    url,
    href: url.href,
    protocol: url.protocol,
    username: url.username,
    password: url.password,
    host: url.host,
    hostname: url.hostname,
    port: url.port,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    origin: url.origin,
    query: parseQueryString(url.search.startsWith("?") ? url.search.slice(1) : url.search, true),
  }
}

export const requireWebUrl = (input: string): ParsedUrl => {
  const parsed = parseAbsoluteUrl(input)
  if (!WEB_PROTOCOLS.has(parsed.protocol)) {
    urlInputError(
      "Use an absolute http or https URL. Other schemes have no web host to clean or tag.",
      "Use a web URL.",
    )
  }
  return parsed
}

export const cleanUrl = (input: string, options: CleanOptions): CleanResult => {
  requireWebUrl(input)
  const parts = splitRawUrl(input.trim())
  const entries = parseQueryString(parts.query, true)
  const removed: Array<QueryPair> = []
  const kept: Array<string> = []
  for (const entry of entries.pairs) {
    const lower = entry.key.toLowerCase()
    const tracking = lower.startsWith("utm_") || (!options.utmOnly && TRACKING_PARAMETERS.has(lower))
    const empty = entry.value.length === 0
    if (tracking || (options.removeEmpty && empty)) {
      removed.push({ key: entry.key, value: entry.value, raw: entry.raw })
      continue
    }
    kept.push(entry.raw)
  }
  const query = (options.sort ? sortQueryParts(kept) : kept).join("&")
  const fragment = options.removeFragment ? "" : parts.fragment
  const url = `${parts.base}${query.length > 0 ? `?${query}` : ""}${fragment}`
  return { url, removed, kept: kept.length, malformed: entries.malformed }
}

export const buildUtmUrl = (
  input: string,
  fields: UtmFields,
  spaceAsPlus: boolean,
): UtmResult => {
  requireWebUrl(input)
  const source = fields.source.trim()
  const medium = fields.medium.trim()
  const campaign = fields.campaign.trim()
  if (source.length === 0 || medium.length === 0 || campaign.length === 0) {
    urlInputError(
      "Enter a campaign source, medium and campaign name.",
      "Check the campaign fields.",
    )
  }
  const parts = splitRawUrl(input.trim())
  const existing = parseQueryString(parts.query, true)
  const kept: Array<string> = []
  const removed: Array<QueryPair> = []
  for (const entry of existing.pairs) {
    if (entry.key.toLowerCase().startsWith("utm_")) {
      removed.push({ key: entry.key, value: entry.value, raw: entry.raw })
    } else {
      kept.push(entry.raw)
    }
  }
  const parameters: Array<QueryPair> = [
    { key: "utm_source", value: source, raw: "" },
    { key: "utm_medium", value: medium, raw: "" },
    { key: "utm_campaign", value: campaign, raw: "" },
  ]
  const term = fields.term.trim()
  const content = fields.content.trim()
  if (term.length > 0) parameters.push({ key: "utm_term", value: term, raw: "" })
  if (content.length > 0) parameters.push({ key: "utm_content", value: content, raw: "" })
  const fresh = parameters.map(
    (pair) =>
      `${encodeQueryComponent(pair.key, spaceAsPlus)}=${encodeQueryComponent(pair.value, spaceAsPlus)}`,
  )
  const query = [...kept, ...fresh].join("&")
  return {
    url: `${parts.base}${query.length > 0 ? `?${query}` : ""}${parts.fragment}`,
    parameters: parameters.map((pair, index) => ({ ...pair, raw: fresh[index] ?? "" })),
    removed,
  }
}
