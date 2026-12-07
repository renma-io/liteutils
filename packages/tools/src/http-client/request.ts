/**
 * Local HTTP request parsing and snippet generation.
 *
 * Nothing in this module calls `fetch`, opens a socket or evaluates a shell.
 * The cURL importer tokenises its input as text and rejects options it cannot
 * represent, so the generated snippet is the only side effect.
 */

export type HttpTarget = "axios" | "curl" | "fetch" | "httpie" | "raw"
export type HttpAuthMode = "none" | "basic" | "bearer"

export interface RequestValues {
  readonly mode: "build" | "import"
  readonly target: HttpTarget
  readonly method: string
  readonly url: string
  readonly headers: string
  readonly body: string
  readonly authMode: HttpAuthMode
  readonly username: string
  readonly password: string
  readonly bearerToken: string
  readonly curlCommand: string
}

export interface HttpHeader {
  readonly name: string
  readonly value: string
}

export interface HttpAuth {
  readonly mode: HttpAuthMode
  readonly username: string
  readonly password: string
  readonly token: string
}

export interface HttpRequest {
  readonly method: string
  readonly url: string
  readonly headers: ReadonlyArray<HttpHeader>
  readonly body: string | undefined
  readonly auth: HttpAuth
}

export interface HttpSnippet {
  readonly code: string
  readonly language: "text" | "js" | "ts"
  readonly fileName: string
}

export class HttpInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "HttpInputError"
  }
}

const fail = (message: string): never => {
  throw new HttpInputError(message)
}

const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u
const hasControl = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code <= 8 || (code >= 10 && code <= 31) || code === 127) return true
  }
  return false
}
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

const NO_AUTH: HttpAuth = { mode: "none", username: "", password: "", token: "" }

export const byteLength = (value: string): number => new TextEncoder().encode(value).length

/** UTF-8 Base64, used for the Basic Authorization value. */
export const base64Utf8 = (value: string): string => {
  const bytes = new TextEncoder().encode(value)
  let result = ""
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0
    const second = bytes[index + 1]
    const third = bytes[index + 2]
    const block = (first << 16) | ((second ?? 0) << 8) | (third ?? 0)
    result += BASE64[(block >> 18) & 63]
    result += BASE64[(block >> 12) & 63]
    result += second === undefined ? "=" : BASE64[(block >> 6) & 63]
    result += third === undefined ? "=" : BASE64[block & 63]
  }
  return result
}

const validateHeaderName = (name: string): string => {
  if (!HEADER_NAME.test(name)) {
    fail(`“${name}” is not a valid header name.`)
  }
  return name
}

const validateHeaderValue = (name: string, value: string): string => {
  if (hasControl(value)) {
    fail(`Header “${name}” contains a control character or a line break.`)
  }
  return value
}

export const parseHeaderLine = (line: string): HttpHeader => {
  if (line.trim().length === 0) fail("Remove the empty header line.")
  if (/^[ \t]/u.test(line)) {
    fail("Folded header lines are not supported. Put each header on one line.")
  }
  const colon = line.indexOf(":")
  if (colon <= 0) fail(`“${line}” is not a Name: value header.`)
  const name = validateHeaderName(line.slice(0, colon).trim())
  const value = validateHeaderValue(name, line.slice(colon + 1).trim())
  return { name, value }
}

const headerIndex = (headers: ReadonlyArray<HttpHeader>, name: string): number =>
  headers.findIndex((header) => header.name.toLowerCase() === name.toLowerCase())

const appendHeader = (headers: HttpHeader[], header: HttpHeader): void => {
  if (headerIndex(headers, header.name) !== -1) {
    fail(`Header “${header.name}” appears more than once. Combine the values or remove one.`)
  }
  headers.push(header)
}

const replaceHeader = (headers: HttpHeader[], header: HttpHeader): void => {
  const index = headerIndex(headers, header.name)
  if (index === -1) headers.push(header)
  else headers[index] = header
}

const parseHeaders = (text: string): HttpHeader[] => {
  const headers: HttpHeader[] = []
  for (const line of text.split(/\r?\n/u)) {
    if (line.trim().length === 0) continue
    appendHeader(headers, parseHeaderLine(line))
  }
  return headers
}

const authHeader = (auth: HttpAuth): HttpHeader | undefined => {
  if (auth.mode === "basic") {
    return {
      name: "Authorization",
      value: `Basic ${base64Utf8(`${auth.username}:${auth.password}`)}`,
    }
  }
  if (auth.mode === "bearer") {
    return { name: "Authorization", value: `Bearer ${auth.token}` }
  }
  return undefined
}

const validateAuth = (auth: HttpAuth): HttpAuth => {
  if (auth.mode === "basic") {
    if (auth.username.length === 0) fail("Add a Basic username.")
    if (auth.username.includes(":")) {
      fail("A Basic username cannot contain a colon. Put the colon in the password instead.")
    }
    if (hasControl(auth.username) || hasControl(auth.password)) {
      fail("Basic credentials contain a control character.")
    }
  }
  if (auth.mode === "bearer") {
    if (auth.token.length === 0) fail("Add a Bearer token.")
    if (/\s/u.test(auth.token) || hasControl(auth.token)) {
      fail("A Bearer token must not contain spaces or control characters.")
    }
  }
  return auth
}

const buildAuth = (values: RequestValues): HttpAuth => {
  if (values.authMode === "basic") {
    return validateAuth({
      mode: "basic",
      username: values.username.trim(),
      password: values.password,
      token: "",
    })
  }
  if (values.authMode === "bearer") {
    return validateAuth({
      mode: "bearer",
      username: "",
      password: "",
      token: values.bearerToken.trim(),
    })
  }
  return NO_AUTH
}

const ensureAuthIsNotDuplicated = (headers: ReadonlyArray<HttpHeader>, auth: HttpAuth): void => {
  if (auth.mode !== "none" && headerIndex(headers, "authorization") !== -1) {
    fail("Remove the Authorization header or turn authentication off; use one or the other.")
  }
}

export const normalizeUrl = (value: string): string => {
  const trimmed = value.trim()
  if (trimmed.length === 0) fail("Add the request URL.")
  if (hasControl(trimmed) || /\s/u.test(trimmed)) {
    fail("The URL must not contain spaces or control characters. Percent-encode them first.")
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return fail("Enter a complete http or https URL, for example https://api.example.com/v1.")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    fail("Only http and https URLs are supported.")
  }
  if (parsed.hostname.length === 0) fail("The URL has no host name.")
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    fail("Credentials in the URL are not supported. Remove them and use the auth fields.")
  }
  return parsed.toString()
}

const normalizeMethod = (value: string): string => {
  const method = value.trim().toUpperCase()
  if (!TOKEN.test(method)) fail(`“${value}” is not a valid HTTP method.`)
  return method
}

export const buildRequest = (values: RequestValues): HttpRequest => {
  if (values.mode === "import") return parseCurlCommand(values.curlCommand)
  const headers = parseHeaders(values.headers)
  const auth = buildAuth(values)
  ensureAuthIsNotDuplicated(headers, auth)
  return {
    method: normalizeMethod(values.method),
    url: normalizeUrl(values.url),
    headers,
    body: values.body.length > 0 ? values.body : undefined,
    auth,
  }
}

export const effectiveHeaders = (request: HttpRequest): ReadonlyArray<HttpHeader> => {
  const auth = authHeader(request.auth)
  return auth === undefined ? request.headers : [...request.headers, auth]
}

const jsString = (value: string): string =>
  JSON.stringify(value).replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029")

export const shellQuote = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`

const curlSnippet = (request: HttpRequest): string => {
  const parts = [`-X ${request.method} ${shellQuote(request.url)}`]
  for (const header of request.headers) {
    parts.push(`-H ${shellQuote(`${header.name}: ${header.value}`)}`)
  }
  if (request.auth.mode === "basic") {
    parts.push(`-u ${shellQuote(`${request.auth.username}:${request.auth.password}`)}`)
  } else if (request.auth.mode === "bearer") {
    parts.push(`-H ${shellQuote(`Authorization: Bearer ${request.auth.token}`)}`)
  }
  if (request.body !== undefined) parts.push(`--data-raw ${shellQuote(request.body)}`)
  return `curl ${parts.join(" \\\n  ")}`
}

const fetchSnippet = (request: HttpRequest): string => {
  const headers = effectiveHeaders(request)
  const lines = [
    `await fetch(${jsString(request.url)}, {`,
    `  method: ${jsString(request.method)},`,
  ]
  if (headers.length > 0) {
    lines.push("  headers: {")
    for (const header of headers) {
      lines.push(`    ${jsString(header.name)}: ${jsString(header.value)},`)
    }
    lines.push("  },")
  }
  if (request.body !== undefined) lines.push(`  body: ${jsString(request.body)},`)
  lines.push("})")
  return lines.join("\n")
}

const axiosSnippet = (request: HttpRequest): string => {
  const headers = effectiveHeaders(request)
  const lines = [
    'import axios from "axios"',
    "",
    "await axios.request({",
    `  method: ${jsString(request.method)},`,
    `  url: ${jsString(request.url)},`,
  ]
  if (headers.length > 0) {
    lines.push("  headers: {")
    for (const header of headers) {
      lines.push(`    ${jsString(header.name)}: ${jsString(header.value)},`)
    }
    lines.push("  },")
  }
  if (request.body !== undefined) lines.push(`  data: ${jsString(request.body)},`)
  lines.push("})")
  return lines.join("\n")
}

const httpieSnippet = (request: HttpRequest): string => {
  const args = [request.method, shellQuote(request.url)]
  for (const header of request.headers) {
    args.push(shellQuote(`${header.name}: ${header.value}`))
  }
  if (request.auth.mode === "basic") {
    args.push(`--auth ${shellQuote(`${request.auth.username}:${request.auth.password}`)}`)
  } else if (request.auth.mode === "bearer") {
    args.push(`--auth-type=bearer --auth ${shellQuote(request.auth.token)}`)
  }
  if (request.body !== undefined) args.push("--raw", shellQuote(request.body))
  if (args.length === 2) return `http ${args.join(" ")}`
  return `http ${args[0]} ${args[1]} \\\n  ${args.slice(2).join(" \\\n  ")}`
}

const rawSnippet = (request: HttpRequest): string => {
  const parsed = new URL(request.url)
  const target = `${parsed.pathname.length === 0 ? "/" : parsed.pathname}${parsed.search}`
  const hostIndex = headerIndex(request.headers, "host")
  const headers = request.headers.filter((_header, index) => index !== hostIndex)
  const lines = [`${request.method} ${target} HTTP/1.1`]
  lines.push(
    `Host: ${hostIndex === -1 ? parsed.host : (request.headers[hostIndex]?.value ?? parsed.host)}`,
  )
  for (const header of headers) lines.push(`${header.name}: ${header.value}`)
  const auth = authHeader(request.auth)
  if (auth !== undefined) lines.push(`${auth.name}: ${auth.value}`)
  if (request.body !== undefined) {
    lines.push("", request.body)
  }
  return lines.join("\n")
}

export const renderSnippet = (request: HttpRequest, target: HttpTarget): HttpSnippet => {
  switch (target) {
    case "axios":
      return { code: axiosSnippet(request), language: "ts", fileName: "request.ts" }
    case "curl":
      return { code: curlSnippet(request), language: "text", fileName: "request.sh" }
    case "fetch":
      return { code: fetchSnippet(request), language: "js", fileName: "request.js" }
    case "httpie":
      return { code: httpieSnippet(request), language: "text", fileName: "request.sh" }
    case "raw":
      return { code: rawSnippet(request), language: "text", fileName: "request.http" }
  }
}

/** POSIX-style quotes and backslashes; no variables, globbing or commands. */
export const tokenizeShell = (command: string): ReadonlyArray<string> => {
  const tokens: string[] = []
  let value = ""
  let started = false
  let quote: "'" | '"' | null = null
  let index = 0
  while (index < command.length) {
    const character = command[index] ?? ""
    if (quote === "'") {
      if (character === "'") quote = null
      else value += character
      index += 1
      continue
    }
    if (quote === '"') {
      if (character === '"') {
        quote = null
        index += 1
        continue
      }
      if (character === "\\") {
        const next = command[index + 1]
        if (next === undefined) fail("The cURL command ends with a backslash. Remove it.")
        if (next === "\n") {
          index += 2
          continue
        }
        if (next === "\r" && command[index + 2] === "\n") {
          index += 3
          continue
        }
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          value += next
          index += 2
          continue
        }
        value += "\\"
        value += next
        index += 2
        continue
      }
      value += character
      index += 1
      continue
    }
    if (character === "'" || character === '"') {
      quote = character
      started = true
      index += 1
      continue
    }
    if (character === "\\") {
      const next = command[index + 1]
      if (next === undefined) fail("The cURL command ends with a backslash. Remove it.")
      if (next === "\n") {
        index += 2
        continue
      }
      if (next === "\r" && command[index + 2] === "\n") {
        index += 3
        continue
      }
      value += next
      started = true
      index += 2
      continue
    }
    if (/\s/u.test(character)) {
      if (started) {
        tokens.push(value)
        value = ""
        started = false
      }
      index += 1
      continue
    }
    value += character
    started = true
    index += 1
  }
  if (quote !== null) fail("Close the quote in the cURL command and try again.")
  if (started) tokens.push(value)
  return tokens
}

const isCurlExecutable = (value: string): boolean => {
  const name = value.split(/[\\/]/u).at(-1)?.toLowerCase() ?? ""
  return name === "curl" || name === "curl.exe"
}

const IGNORED_LONG_FLAGS = new Set([
  "--compressed",
  "--location",
  "--location-trusted",
  "--silent",
  "--show-error",
  "--insecure",
  "--fail",
  "--fail-with-body",
  "--verbose",
  "--globoff",
  "--http1.0",
  "--http1.1",
  "--http2",
  "--http2-prior-knowledge",
  "--no-progress-meter",
  "--progress-bar",
  "--include",
  "--remote-name",
  "--remote-name-all",
  "--create-dirs",
  "--tcp-nodelay",
  "--raw",
  "--no-buffer",
])

const IGNORED_LONG_VALUES = new Set([
  "--max-time",
  "--connect-timeout",
  "--retry",
  "--retry-delay",
  "--retry-max-time",
  "--output",
  "--output-dir",
  "--write-out",
  "--cookie-jar",
  "--dump-header",
  "--limit-rate",
  "--stderr",
  "--trace",
  "--trace-ascii",
  "--keepalive-time",
])

const REJECTED_LONG_VALUES = new Set([
  "--proxy",
  "--proxy-user",
  "--cert",
  "--key",
  "--cacert",
  "--capath",
  "--resolve",
  "--connect-to",
  "--config",
  "--next",
  "--form",
  "--form-string",
  "--upload-file",
  "--data-urlencode",
  "--url-query",
  "--request-target",
  "--get",
  "--unix-socket",
  "--interface",
  "--dns-servers",
  "--doh-url",
  "--tlsv1",
  "--tlsv1.0",
  "--tlsv1.1",
  "--tlsv1.2",
  "--tlsv1.3",
  "--sslv2",
  "--sslv3",
  "--http3",
  "--aws-sigv4",
  "--negotiate",
  "--digest",
  "--ntlm",
  "--anyauth",
  "--netrc",
  "--netrc-file",
])

export const parseCurlCommand = (command: string): HttpRequest => {
  const tokens = [...tokenizeShell(command)]
  if (tokens.length === 0) fail("Paste a cURL command first.")
  if (tokens[0] === "$") tokens.shift()
  const executable = tokens.shift()
  if (executable === undefined || !isCurlExecutable(executable)) {
    fail("Start the command with curl, for example curl -X GET 'https://example.com'.")
  }

  const headers: HttpHeader[] = []
  let url: string | undefined
  let method: string | undefined
  let body: string | undefined
  let bodyProvided = false
  let jsonMode = false
  let head = false
  let auth: HttpAuth = NO_AUTH
  let position = 0

  const setUrl = (value: string): void => {
    if (value === "-") fail("Reading a URL or body from stdin is not supported. Paste the value.")
    if (url !== undefined) fail("Only one URL is supported per cURL command.")
    url = value
  }

  const setBody = (value: string, allowAt: boolean): void => {
    if (!allowAt && value.startsWith("@")) {
      fail("Reading the body from a file with @ is not supported. Paste the body instead.")
    }
    body = body === undefined ? value : `${body}&${value}`
    bodyProvided = true
  }

  const setBasic = (value: string): void => {
    const colon = value.indexOf(":")
    if (colon <= 0) {
      fail("Use -u user:password for Basic auth; a password prompt is not available here.")
    }
    auth = {
      mode: "basic",
      username: value.slice(0, colon),
      password: value.slice(colon + 1),
      token: "",
    }
  }

  const setBearer = (value: string): void => {
    auth = { mode: "bearer", username: "", password: "", token: value }
  }

  const setCookie = (value: string): void => {
    const existing = headerIndex(headers, "cookie")
    if (existing === -1) {
      headers.push({ name: "Cookie", value })
    } else {
      const previous = headers[existing]
      if (previous !== undefined) {
        headers[existing] = { name: previous.name, value: `${previous.value}; ${value}` }
      }
    }
  }

  const requireValue = (name: string, attached: string | undefined): string => {
    if (attached !== undefined) return attached
    const value = tokens[position]
    if (value === undefined) return fail(`Add a value after ${name}.`)
    position += 1
    return value
  }

  const handleLong = (name: string, attached: string | undefined): void => {
    switch (name) {
      case "--request":
        method = normalizeMethod(requireValue(name, attached))
        return
      case "--url":
        setUrl(requireValue(name, attached))
        return
      case "--header": {
        appendHeader(headers, parseHeaderLine(requireValue(name, attached)))
        return
      }
      case "--data":
      case "--data-ascii":
      case "--data-binary":
        setBody(requireValue(name, attached), false)
        return
      case "--data-raw":
        setBody(requireValue(name, attached), true)
        return
      case "--json":
        setBody(requireValue(name, attached), false)
        jsonMode = true
        return
      case "--user":
        setBasic(requireValue(name, attached))
        return
      case "--oauth2-bearer":
        setBearer(requireValue(name, attached))
        return
      case "--user-agent":
        replaceHeader(headers, {
          name: "User-Agent",
          value: validateHeaderValue("User-Agent", requireValue(name, attached)),
        })
        return
      case "--referer":
        replaceHeader(headers, {
          name: "Referer",
          value: validateHeaderValue("Referer", requireValue(name, attached)),
        })
        return
      case "--cookie":
        setCookie(requireValue(name, attached))
        return
      case "--head":
        head = true
        return
      default:
        break
    }
    if (IGNORED_LONG_FLAGS.has(name)) {
      if (attached !== undefined) fail(`${name} does not take a value.`)
      return
    }
    if (IGNORED_LONG_VALUES.has(name)) {
      requireValue(name, attached)
      return
    }
    if (REJECTED_LONG_VALUES.has(name)) {
      fail(`The cURL option ${name} is not supported by this converter.`)
    }
    return fail(`The cURL option ${name} is not supported. Paste the expanded request instead.`)
  }

  const handleShort = (token: string): void => {
    const flags = token.slice(1)
    let offset = 0
    while (offset < flags.length) {
      const flag = flags[offset] ?? ""
      offset += 1
      const attached = offset < flags.length ? flags.slice(offset) : undefined
      const take = (name: string): string => {
        const value = requireValue(name, attached)
        offset = flags.length
        return value
      }
      switch (flag) {
        case "X":
          method = normalizeMethod(take("-X"))
          break
        case "H":
          appendHeader(headers, parseHeaderLine(take("-H")))
          break
        case "d":
          setBody(take("-d"), false)
          break
        case "u":
          setBasic(take("-u"))
          break
        case "A":
          replaceHeader(headers, {
            name: "User-Agent",
            value: validateHeaderValue("User-Agent", take("-A")),
          })
          break
        case "e":
          replaceHeader(headers, {
            name: "Referer",
            value: validateHeaderValue("Referer", take("-e")),
          })
          break
        case "b":
          setCookie(take("-b"))
          break
        case "I":
          head = true
          break
        case "m":
        case "o":
        case "w":
        case "D":
        case "c":
          take(`-${flag}`)
          break
        case "s":
        case "S":
        case "L":
        case "k":
        case "f":
        case "v":
        case "i":
        case "N":
        case "#":
        case "4":
        case "6":
        case "0":
        case "g":
        case "q":
          break
        case "F":
        case "T":
        case "G":
        case "K":
        case "x":
        case "n":
          fail(`The cURL option -${flag} is not supported by this converter.`)
        default:
          fail(`The cURL option -${flag} is not supported. Paste the expanded request instead.`)
      }
    }
  }

  let positionalOnly = false
  while (position < tokens.length) {
    const token = tokens[position] ?? ""
    position += 1
    if (!positionalOnly && token === "--") {
      positionalOnly = true
      continue
    }
    if (!positionalOnly && token.startsWith("--")) {
      const equals = token.indexOf("=")
      const name = equals === -1 ? token : token.slice(0, equals)
      const attached = equals === -1 ? undefined : token.slice(equals + 1)
      handleLong(name, attached)
      continue
    }
    if (!positionalOnly && token.startsWith("-") && token !== "-") {
      handleShort(token)
      continue
    }
    setUrl(token)
  }

  if (url === undefined) return fail("Add the URL to the cURL command.")
  if (bodyProvided) {
    if (jsonMode) {
      if (headerIndex(headers, "content-type") === -1) {
        headers.push({ name: "Content-Type", value: "application/json" })
      }
      if (headerIndex(headers, "accept") === -1) {
        headers.push({ name: "Accept", value: "application/json" })
      }
    } else if (headerIndex(headers, "content-type") === -1) {
      headers.push({ name: "Content-Type", value: "application/x-www-form-urlencoded" })
    }
  }
  const normalizedMethod = method ?? (head ? "HEAD" : bodyProvided ? "POST" : "GET")
  const requestAuth = validateAuth(auth)
  ensureAuthIsNotDuplicated(headers, requestAuth)
  return {
    method: normalizeMethod(normalizedMethod),
    url: normalizeUrl(url),
    headers,
    body: bodyProvided ? (body ?? "") : undefined,
    auth: requestAuth,
  }
}
