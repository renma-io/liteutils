import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { base64Utf8, parseCurlCommand, shellQuote, tokenizeShell } from "./request.ts"

const codeOf = (result: ReturnType<typeof computeWith>): CodeBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block as NoticeBlock
}

const statsOf = (result: ReturnType<typeof computeWith>): StatsBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const stat = (stats: StatsBlock, label: string): string =>
  stats.items.find((item) => item.label === label)?.value ?? ""

const curl = (overrides: Parameters<typeof computeWith>[1] = {}) =>
  computeWith(definition, { mode: "build", target: "curl", ...overrides })

describe("http-client", () => {
  it("ships the exact six inventory presets, categories, locks and defaults", () => {
    expect(definition.meta).toBe(meta)
    expect(meta).toMatchObject({
      id: "http-client",
      kind: "compute",
      layout: "form",
      icon: "code",
      output: "text",
    })
    expect(meta.presets).toHaveLength(6)
    const rows = meta.presets.map((preset) => ({
      slug: preset.slug,
      name: preset.name,
      category: preset.category,
      alsoIn: preset.alsoIn,
      ...("locked" in preset ? { locked: preset.locked } : {}),
      ...("defaults" in preset ? { defaults: preset.defaults } : {}),
    }))
    expect(rows).toEqual([
      {
        slug: "axios-generator",
        name: "Axios Code Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "build", target: "axios" },
      },
      {
        slug: "curl-converter",
        name: "cURL Converter",
        category: "developer",
        alsoIn: [],
        locked: { mode: "import" },
        defaults: { target: "raw" },
      },
      {
        slug: "curl-generator",
        name: "cURL Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "build", target: "curl" },
      },
      {
        slug: "fetch-generator",
        name: "fetch() Code Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "build", target: "fetch" },
      },
      {
        slug: "http-client",
        name: "HTTP Client",
        category: "developer",
        alsoIn: [],
        defaults: { target: "raw" },
      },
      {
        slug: "httpie-generator",
        name: "HTTPie Command Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "build", target: "httpie" },
      },
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo).toHaveLength(3)
      expect(preset.copy.faq).toHaveLength(3)
    }
  })

  it("declares the request fields and hides the controls for other modes", () => {
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "build" })
    expect(meta.fields.target).toMatchObject({ type: "choice", default: "curl" })
    expect(meta.fields.method).toMatchObject({
      type: "choice",
      default: "POST",
      visibleWhen: { field: "mode", is: ["build"] },
    })
    expect(meta.fields.url).toMatchObject({
      type: "text",
      default: "https://api.example.com/v1/messages",
      mono: true,
    })
    expect(meta.fields.headers).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.body).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.authMode).toMatchObject({ type: "choice", default: "none" })
    expect(meta.fields.username).toMatchObject({
      type: "text",
      visibleWhen: { field: "authMode", is: ["basic"] },
    })
    expect(meta.fields.password).toMatchObject({
      type: "text",
      visibleWhen: { field: "authMode", is: ["basic"] },
    })
    expect(meta.fields.bearerToken).toMatchObject({
      type: "text",
      visibleWhen: { field: "authMode", is: ["bearer"] },
    })
    expect(meta.fields.curlCommand).toMatchObject({
      type: "text",
      multiline: true,
      visibleWhen: { field: "mode", is: ["import"] },
    })
  })

  it("produces a default answer for every preset", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(6)
    expect(results[0]?.primaryText).toContain('import axios from "axios"')
    expect(results[0]?.primaryText).toContain('method: "POST"')
    expect(results[0]?.primaryText).toContain('data: "{\\"message\\":\\"Hello\\"}"')
    expect(results[1]?.primaryText).toContain("POST /v1/messages HTTP/1.1")
    expect(results[1]?.primaryText).toContain("Host: api.example.com")
    expect(results[2]?.primaryText).toContain("curl -X POST")
    expect(results[3]?.primaryText).toContain("await fetch(")
    expect(results[4]?.primaryText).toContain("POST /v1/messages HTTP/1.1")
    expect(results[5]?.primaryText).toContain("http POST")
  })

  it("generates a safely quoted cURL command with headers and body", () => {
    const result = curl({
      url: "https://example.com/it's-ready?x=1",
      headers: "X-Note: it's fine\nAccept: application/json",
      body: "line one\nsecond line",
    })
    const code = codeOf(result).code
    expect(code).toContain("curl -X POST 'https://example.com/it'\\''s-ready?x=1'")
    expect(code).toContain("-H 'X-Note: it'\\''s fine'")
    expect(code).toContain("-H 'Accept: application/json'")
    expect(code).toContain("--data-raw 'line one\nsecond line'")
    expect(codeOf(result).language).toBe("text")
    expect(codeOf(result).fileName).toBe("request.sh")
    expect(result.primaryText).toBe(code)
    expect(stat(statsOf(result), "Method")).toBe("POST")
    expect(stat(statsOf(result), "Headers")).toBe("2")
    expect(stat(statsOf(result), "Body")).toBe("20 B")
  })

  it("escapes shell quotes without executing shell syntax", () => {
    expect(shellQuote("a'b")).toBe("'a'\\''b'")
    expect(shellQuote("$HOME `id` $(whoami)")).toBe("'$HOME `id` $(whoami)'")
    const result = curl({ headers: "X-Note: $(touch /tmp/nope)", body: "`id`" })
    expect(codeOf(result).code).toContain("'X-Note: $(touch /tmp/nope)'")
    expect(codeOf(result).code).toContain("--data-raw '`id`'")
  })

  it("keeps a leading @ literal by using --data-raw", () => {
    const result = curl({ body: "@not-a-file" })
    expect(codeOf(result).code).toContain("--data-raw '@not-a-file'")
  })

  it("renders Basic auth as -u in cURL and an Authorization header elsewhere", () => {
    const basic = {
      url: "https://example.com/private",
      headers: "Accept: application/json",
      body: "",
      authMode: "basic" as const,
      username: " ada ",
      password: "love:lace",
    }
    const curlResult = curl(basic)
    expect(codeOf(curlResult).code).toContain("-u 'ada:love:lace'")
    expect(stat(statsOf(curlResult), "Auth")).toBe("Basic")

    const fetchResult = computeWith(definition, { mode: "build", target: "fetch", ...basic })
    expect(codeOf(fetchResult).code).toContain('"Authorization": "Basic YWRhOmxvdmU6bGFjZQ=="')
    expect(codeOf(fetchResult).code).toContain('"Accept": "application/json"')
    expect(base64Utf8("ada:lovelace")).toBe("YWRhOmxvdmVsYWNl")
  })

  it("quotes Bearer tokens for cURL and HTTPie", () => {
    const values = {
      url: "https://example.com/private",
      headers: "",
      body: "",
      authMode: "bearer" as const,
      bearerToken: "tok'en",
    }
    const curlResult = curl(values)
    expect(codeOf(curlResult).code).toContain("-H 'Authorization: Bearer tok'\\''en'")
    expect(stat(statsOf(curlResult), "Auth")).toBe("Bearer")

    const httpie = computeWith(definition, { mode: "build", target: "httpie", ...values })
    expect(codeOf(httpie).code).toContain("--auth-type=bearer")
    expect(codeOf(httpie).code).toContain("--auth 'tok'\\''en'")
    expect(codeOf(httpie).code).not.toContain("--data-raw")
  })

  it("generates a fetch() call with JavaScript escaping", () => {
    const result = computeWith(definition, {
      mode: "build",
      target: "fetch",
      method: "PUT",
      url: "https://example.com/items/42?q=it's",
      headers: 'X-Note: he said "hi"\\nAccept: application/json'.replace("\\n", "\n"),
      body: '{\n  "quote": "a \\"b\\"",\n  "line": "c\\\\d"\n}',
    })
    const code = codeOf(result).code
    expect(code).toContain('method: "PUT"')
    expect(code).toContain('"X-Note": "he said \\"hi\\""')
    expect(code).toContain('"Accept": "application/json"')
    expect(code).toContain(
      'body: "{\\n  \\"quote\\": \\"a \\\\\\"b\\\\\\"\\",\\n  \\"line\\": \\"c\\\\\\\\d\\"\\n}"',
    )
    expect(codeOf(result).language).toBe("js")
    expect(codeOf(result).fileName).toBe("request.js")
  })

  it("generates an Axios request with an import, headers and data", () => {
    const result = computeWith(definition, {
      mode: "build",
      target: "axios",
      method: "PATCH",
      url: "https://example.com/v1/items/42",
      headers: "Content-Type: application/json",
      body: '{"state":"ready"}',
    })
    const code = codeOf(result).code
    expect(code.startsWith('import axios from "axios"\n\n')).toBe(true)
    expect(code).toContain('method: "PATCH"')
    expect(code).toContain('url: "https://example.com/v1/items/42"')
    expect(code).toContain('"Content-Type": "application/json"')
    expect(code).toContain('data: "{\\"state\\":\\"ready\\"}"')
    expect(codeOf(result).language).toBe("ts")
    expect(codeOf(result).fileName).toBe("request.ts")
  })

  it("generates an HTTPie command and omits the body for GET", () => {
    const result = computeWith(definition, {
      mode: "build",
      target: "httpie",
      method: "GET",
      url: "https://example.com/search?q=pdf",
      headers: "Accept: application/json",
      body: "",
    })
    const code = codeOf(result).code
    expect(code).toBe(
      "http GET 'https://example.com/search?q=pdf' \\\n  'Accept: application/json'",
    )
    expect(stat(statsOf(result), "Body")).toBe("None")
  })

  it("renders raw HTTP with a derived Host, path and body", () => {
    const result = computeWith(definition, {
      mode: "build",
      target: "raw",
      method: "DELETE",
      url: "https://api.example.com:8443/v1/items/42?hard=true#ignored",
      headers: "X-Trace: abc",
      body: "",
    })
    expect(codeOf(result).code).toBe(
      ["DELETE /v1/items/42?hard=true HTTP/1.1", "Host: api.example.com:8443", "X-Trace: abc"].join(
        "\n",
      ),
    )
    expect(codeOf(result).fileName).toBe("request.http")
  })

  it("uses a supplied Host header once in raw HTTP and adds auth last", () => {
    const result = computeWith(definition, {
      mode: "build",
      target: "raw",
      method: "GET",
      url: "https://example.com/health",
      headers: "Host: internal.example\nAccept: text/plain",
      body: "",
      authMode: "bearer",
      bearerToken: "abc123",
    })
    expect(codeOf(result).code).toBe(
      [
        "GET /health HTTP/1.1",
        "Host: internal.example",
        "Accept: text/plain",
        "Authorization: Bearer abc123",
      ].join("\n"),
    )
  })

  it("parses the default cURL command back into a request", () => {
    const result = computeWith(definition, { mode: "import", target: "curl" })
    expect(codeOf(result).code).toBe(
      [
        "curl -X POST 'https://api.example.com/v1/messages' \\",
        "  -H 'Content-Type: application/json' \\",
        '  --data-raw \'{"message":"Hello"}\'',
      ].join("\n"),
    )
    expect(stat(statsOf(result), "Source")).toBe("cURL command")
  })

  it("parses continuations, double quotes and Basic auth", () => {
    const command = [
      "curl \\",
      '  --request PATCH "https://example.com/v1/items/42" \\',
      '  --header "X-Trace: abc" \\',
      "  --user 'ada:secret' \\",
      '  --data-raw "{\\"state\\":\\"ready\\"}"',
    ].join("\n")
    const request = parseCurlCommand(command)
    expect(request.method).toBe("PATCH")
    expect(request.url).toBe("https://example.com/v1/items/42")
    expect(request.headers).toEqual([
      { name: "X-Trace", value: "abc" },
      { name: "Content-Type", value: "application/x-www-form-urlencoded" },
    ])
    expect(request.auth).toEqual({
      mode: "basic",
      username: "ada",
      password: "secret",
      token: "",
    })
    expect(request.body).toBe('{"state":"ready"}')
  })

  it("parses --json, repeated -d values, combined short flags and HEAD", () => {
    const json = parseCurlCommand("curl --json '{\"ok\":true}' https://example.com/api")
    expect(json.method).toBe("POST")
    expect(json.headers).toEqual([
      { name: "Content-Type", value: "application/json" },
      { name: "Accept", value: "application/json" },
    ])

    const form = parseCurlCommand("curl -d 'a=1' -d 'b=2' https://example.com/form")
    expect(form.body).toBe("a=1&b=2")
    expect(form.headers).toEqual([
      { name: "Content-Type", value: "application/x-www-form-urlencoded" },
    ])

    const combined = parseCurlCommand("curl -sSL -XDELETE https://example.com/item")
    expect(combined.method).toBe("DELETE")
    expect(combined.headers).toEqual([])

    const head = parseCurlCommand("curl -I https://example.com")
    expect(head.method).toBe("HEAD")
    expect(head.body).toBeUndefined()
  })

  it("does not expand shell variables or evaluate substitutions in imported headers", () => {
    const request = parseCurlCommand(
      'curl -H "X-Key: $TOKEN" -H "X-Cmd: $(id)" https://example.com',
    )
    expect(request.headers).toEqual([
      { name: "X-Key", value: "$TOKEN" },
      { name: "X-Cmd", value: "$(id)" },
    ])
  })

  it("tokenises quotes, empty arguments and backslashes", () => {
    expect(tokenizeShell("curl 'a b' \"c\\\"d\" e\\ f ''")).toEqual([
      "curl",
      "a b",
      'c"d',
      "e f",
      "",
    ])
    expect(() => tokenizeShell("curl 'unterminated")).toThrow(/Close the quote/u)
  })

  it("returns notices for unsupported, malformed and incomplete cURL input", () => {
    const unsupported = computeWith(definition, {
      mode: "import",
      curlCommand: "curl -F file=@photo.png https://example.com",
    })
    expect(noticeOf(unsupported)).toMatchObject({
      tone: "error",
      title: "Check the cURL command.",
    })
    expect(noticeOf(unsupported).body).toContain("not supported")

    const unknown = computeWith(definition, {
      mode: "import",
      curlCommand: "curl --wat https://example.com",
    })
    expect(noticeOf(unknown).body).toContain("--wat")

    const noUrl = computeWith(definition, { mode: "import", curlCommand: "curl -X GET" })
    expect(noticeOf(noUrl).body).toBe("Add the URL to the cURL command.")

    const fileBody = computeWith(definition, {
      mode: "import",
      curlCommand: "curl -d @body.json https://example.com",
    })
    expect(noticeOf(fileBody).body).toContain("Paste the body")

    const noPassword = computeWith(definition, {
      mode: "import",
      curlCommand: "curl -u ada https://example.com",
    })
    expect(noticeOf(noPassword).body).toContain("user:password")

    const badQuote = computeWith(definition, {
      mode: "import",
      curlCommand: "curl 'https://example.com",
    })
    expect(noticeOf(badQuote).body).toContain("Close the quote")

    const notCurl = computeWith(definition, {
      mode: "import",
      curlCommand: "wget https://example.com",
    })
    expect(noticeOf(notCurl).body).toContain("Start the command with curl")
  })

  it("rejects malformed headers, duplicate names and auth conflicts", () => {
    const badName = curl({ headers: "Bad Header: x" })
    expect(noticeOf(badName).title).toBe("Check the request.")
    expect(noticeOf(badName).body).toContain("not a valid header name")

    const folded = curl({ headers: "Accept: a\n b" })
    expect(noticeOf(folded).body).toContain("Folded header lines")

    const duplicate = curl({ headers: "Accept: a\naccept: b" })
    expect(noticeOf(duplicate).body).toContain("appears more than once")

    const control = curl({ headers: "X-Test: a\u0001b" })
    expect(noticeOf(control).body).toContain("control character")

    const conflict = curl({
      headers: "Authorization: Bearer one",
      authMode: "bearer",
      bearerToken: "two",
    })
    expect(noticeOf(conflict).body).toContain("Remove the Authorization header")
  })

  it("rejects bad URLs and bad auth values", () => {
    expect(noticeOf(curl({ url: "ftp://example.com/file" })).body).toBe(
      "Only http and https URLs are supported.",
    )
    expect(noticeOf(curl({ url: "https://user:pass@example.com" })).body).toContain(
      "Credentials in the URL",
    )
    expect(noticeOf(curl({ url: "not a url" })).body).toContain("Percent-encode")
    expect(noticeOf(curl({ url: "   " })).body).toBe("Add the request URL.")
    expect(
      noticeOf(curl({ authMode: "basic", username: "ada:lovelace", password: "" })).body,
    ).toContain("cannot contain a colon")
    expect(noticeOf(curl({ authMode: "basic", username: " ", password: "" })).body).toBe(
      "Add a Basic username.",
    )
    expect(noticeOf(curl({ authMode: "bearer", bearerToken: "two words" })).body).toContain(
      "must not contain spaces",
    )
    expect(noticeOf(curl({ authMode: "bearer", bearerToken: "  " })).body).toBe(
      "Add a Bearer token.",
    )
  })

  it("never calls fetch while building or parsing a request", () => {
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (() => {
      calls += 1
      throw new Error("network access is forbidden")
    }) as typeof fetch
    try {
      curl({ url: "https://example.com/a", body: "payload" })
      computeWith(definition, {
        mode: "import",
        curlCommand: "curl -X POST -d 'payload' https://example.com/a",
      })
    } finally {
      globalThis.fetch = original
    }
    expect(calls).toBe(0)
  })
})
