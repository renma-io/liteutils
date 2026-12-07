import { F, defineMeta } from "@liteutils/toolkit"

export const MODE_OPTIONS = [
  ["build", "Build a request"],
  ["import", "Import a cURL command"],
] as const

export const TARGET_OPTIONS = [
  ["curl", "cURL"],
  ["fetch", "fetch()"],
  ["axios", "Axios"],
  ["httpie", "HTTPie"],
  ["raw", "Raw HTTP"],
] as const

export const METHOD_OPTIONS = [
  ["GET", "GET"],
  ["POST", "POST"],
  ["PUT", "PUT"],
  ["PATCH", "PATCH"],
  ["DELETE", "DELETE"],
  ["HEAD", "HEAD"],
  ["OPTIONS", "OPTIONS"],
] as const

export const AUTH_OPTIONS = [
  ["none", "None"],
  ["basic", "Basic"],
  ["bearer", "Bearer token"],
] as const

const DEFAULT_URL = "https://api.example.com/v1/messages"
const DEFAULT_HEADERS = "Content-Type: application/json"
const DEFAULT_BODY = '{"message":"Hello"}'
const DEFAULT_CURL =
  "curl -X POST 'https://api.example.com/v1/messages' -H 'Content-Type: application/json' -d '{\"message\":\"Hello\"}'"

/**
 * One compute implementation serves the six inventory HTTP tools. The four
 * code generators lock `target`; the converter locks `mode: "import"`. No
 * request is ever sent: every mode only parses and formats text locally.
 */
export const meta = defineMeta({
  id: "http-client",
  kind: "compute",
  layout: "form",
  icon: "code",
  output: "text",
  fields: {
    mode: F.choice("Mode", "build", MODE_OPTIONS, {
      hint: "Build a request from the fields, or paste one cURL command to read it back.",
    }),
    target: F.choice("Output", "curl", TARGET_OPTIONS, {
      hint: "The snippet is generated as text. Nothing is executed or fetched.",
    }),
    method: F.choice("Method", "POST", METHOD_OPTIONS, {
      visibleWhen: { field: "mode", is: ["build"] },
    }),
    url: F.text("URL", DEFAULT_URL, {
      mono: true,
      placeholder: "https://api.example.com/v1/messages",
      hint: "Only http and https URLs are accepted. Credentials in the URL are rejected; use the auth fields.",
      visibleWhen: { field: "mode", is: ["build"] },
    }),
    headers: F.text("Headers", DEFAULT_HEADERS, {
      multiline: true,
      mono: true,
      placeholder: "Content-Type: application/json\nAccept: application/json",
      hint: "One Name: value per line. Duplicate names, folded lines and control characters are rejected.",
      visibleWhen: { field: "mode", is: ["build"] },
    }),
    body: F.text("Body", DEFAULT_BODY, {
      multiline: true,
      mono: true,
      placeholder: '{"message":"Hello"}',
      hint: "Sent literally. Quoting is escaped for the chosen output; the body is never evaluated.",
      visibleWhen: { field: "mode", is: ["build"] },
    }),
    authMode: F.choice("Authentication", "none", AUTH_OPTIONS, {
      visibleWhen: { field: "mode", is: ["build"] },
    }),
    username: F.text("Username", "ada", {
      mono: true,
      placeholder: "ada",
      hint: "Basic auth is encoded locally. A colon is not allowed in the username.",
      visibleWhen: { field: "authMode", is: ["basic"] },
    }),
    password: F.text("Password", "lovelace", {
      mono: true,
      placeholder: "lovelace",
      hint: "Used only to build a Basic Authorization header in the snippet.",
      visibleWhen: { field: "authMode", is: ["basic"] },
    }),
    bearerToken: F.text("Bearer token", "sk_live_example", {
      mono: true,
      placeholder: "sk_live_example",
      hint: "Placed after “Bearer ”. Spaces and control characters are rejected.",
      visibleWhen: { field: "authMode", is: ["bearer"] },
    }),
    curlCommand: F.text("cURL command", DEFAULT_CURL, {
      multiline: true,
      mono: true,
      placeholder: "curl -X POST 'https://example.com' -H 'Accept: application/json'",
      hint: "One command. Quotes, backslash continuations and the supported flags documented below are understood; shell variables are not expanded.",
      visibleWhen: { field: "mode", is: ["import"] },
    }),
  },
  presets: [
    {
      slug: "axios-generator",
      name: "Axios Code Generator",
      description:
        "Build an Axios request with method, URL, headers, body and auth, then copy the TypeScript.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "axios request",
        "axios code",
        "javascript http",
        "api request",
        "axios generator",
      ],
      locked: { mode: "build", target: "axios" },
      copy: {
        example: "POST /v1/messages with a JSON body → await axios.request({ … })",
        howTo: [
          "Enter the method, URL, headers and optional body",
          "Choose no auth, Basic or a Bearer token",
          "Copy the generated axios.request call",
        ],
        faq: [
          {
            q: "Does this page call my API?",
            a: "No. It only writes a TypeScript snippet from the fields. The network request happens only if you run the copied code yourself.",
          },
          {
            q: "Is the body sent as an object or a string?",
            a: "It is kept as the exact string you typed, so a JSON body is not silently reordered or converted. axios sends that string unchanged.",
          },
          {
            q: "Where do the Basic credentials go?",
            a: "They are Base64-encoded into an Authorization header in the generated snippet. Treat the copied code as a secret if it contains real credentials.",
          },
        ],
      },
    },
    {
      slug: "curl-converter",
      name: "cURL Converter",
      description:
        "Convert one pasted cURL command into a readable request and a fresh code snippet.",
      category: "developer",
      alsoIn: [],
      keywords: ["curl converter", "curl parser", "curl to fetch", "import curl", "http request"],
      locked: { mode: "import" },
      defaults: { target: "raw" },
      copy: {
        example: "curl -X POST … -H 'Content-Type: application/json' -d '{\"ok\":true}'",
        howTo: [
          "Paste one cURL command",
          "Pick the output you want: raw HTTP, cURL, fetch, Axios or HTTPie",
          "Check the parsed method, headers and body, then copy the result",
        ],
        faq: [
          {
            q: "Which cURL options are understood?",
            a: "The parser handles -X/--request, -H/--header, -d/--data, --data-raw, --data-binary, --json, -u/--user, --oauth2-bearer, -A/--user-agent, -e/--referer, -b/--cookie, -I/--head, --url, quotes and backslash line continuations. Unknown flags get a notice instead of being guessed.",
          },
          {
            q: "Why are some cURL flags rejected?",
            a: "File uploads, forms, --data-urlencode, proxies, client certificates, DNS overrides, --next and --config depend on files or connection behaviour the text converter cannot represent. Paste the expanded values instead.",
          },
          {
            q: "Are shell variables expanded?",
            a: "No. The command is tokenised, never executed, and $NAME or $(command) stays literal. Replace variables with their values before converting.",
          },
        ],
      },
    },
    {
      slug: "curl-generator",
      name: "cURL Generator",
      description:
        "Build a safely quoted cURL command with headers, body and Basic or Bearer auth.",
      category: "developer",
      alsoIn: [],
      keywords: ["curl generator", "curl command", "http request", "bash curl", "api curl"],
      locked: { mode: "build", target: "curl" },
      copy: {
        example: "POST https://api.example.com/v1/messages → curl -X POST …",
        howTo: [
          "Choose the method and enter the URL",
          "Add one header per line and an optional body",
          "Copy the command; every argument is single-quoted safely",
        ],
        faq: [
          {
            q: "Is the generated command safe to paste into a shell?",
            a: "Every URL, header, credential and body is single-quoted, and each embedded single quote becomes '\\'' so the value cannot break out of its argument. The command is still only text until you run it.",
          },
          {
            q: "Why does the body use --data-raw?",
            a: "cURL treats a leading @ in -d or --data as a file name. --data-raw sends the value literally, so an @ in JSON or text is never read from disk.",
          },
          {
            q: "Does it send the request?",
            a: "No. The page generates the command locally and issues no network request of its own.",
          },
        ],
      },
    },
    {
      slug: "fetch-generator",
      name: "fetch() Code Generator",
      description:
        "Generate a fetch() call with escaped strings and headers for a request you describe.",
      category: "developer",
      alsoIn: [],
      keywords: ["fetch generator", "javascript fetch", "fetch request", "api code", "http client"],
      locked: { mode: "build", target: "fetch" },
      copy: {
        example: 'POST with JSON → await fetch("https://…", { method: "POST", … })',
        howTo: [
          "Enter the method, URL, headers and body",
          "Select Basic or Bearer auth when the API needs it",
          "Copy the fetch() call into your script",
        ],
        faq: [
          {
            q: "Are quotes and backslashes escaped?",
            a: "Yes. URLs, header names, header values and the body use JavaScript string escaping, so a quote or a line break cannot end the generated string early.",
          },
          {
            q: "Why is the body a string?",
            a: "The exact body you typed is preserved. If your API expects JSON and you prefer an object, parse the string or replace it with JSON.stringify in your own code.",
          },
          {
            q: "Can the browser send every header?",
            a: "No. Browsers control headers such as Host, Content-Length and Cookie. The snippet includes what you entered, but a browser may ignore forbidden request headers when it runs.",
          },
        ],
      },
    },
    {
      slug: "http-client",
      name: "HTTP Client",
      description:
        "Write an HTTP request and copy it as a raw message, cURL, fetch, Axios or HTTPie.",
      category: "developer",
      alsoIn: [],
      keywords: ["http client", "http request", "raw http", "api request", "request builder"],
      defaults: { target: "raw" },
      copy: {
        example: "POST /v1/messages → POST /v1/messages HTTP/1.1 with Host and JSON",
        howTo: [
          "Describe the request with a method, URL, headers, body and auth",
          "Pick raw HTTP, cURL, fetch, Axios or HTTPie",
          "Copy the generated message; nothing is sent",
        ],
        faq: [
          {
            q: "What does Raw HTTP show?",
            a: "The request line with the path and query, a Host header derived from the URL, your headers, an Authorization header when auth is on, and the literal body after one blank line.",
          },
          {
            q: "Can I import an existing request?",
            a: "Yes. Switch Mode to Import a cURL command. The parsed request can then be written as raw HTTP, cURL, fetch, Axios or HTTPie.",
          },
          {
            q: "Is this a network client?",
            a: "No. There is no send button and no fetch call in the implementation. It is a request builder and code generator that runs entirely on the device.",
          },
        ],
      },
    },
    {
      slug: "httpie-generator",
      name: "HTTPie Command Generator",
      description:
        "Generate a safely quoted HTTPie command with headers, body and Basic or Bearer auth.",
      category: "developer",
      alsoIn: [],
      keywords: ["httpie generator", "httpie command", "http request", "api cli", "httpie"],
      locked: { mode: "build", target: "httpie" },
      copy: {
        example: "POST https://api.example.com/v1/messages → http POST … --raw '…'",
        howTo: [
          "Choose the method and enter the URL",
          "Add headers, an optional body and auth",
          "Copy the quoted http command",
        ],
        faq: [
          {
            q: "How is the body passed?",
            a: "With --raw and one safely quoted argument. Headers use HTTPie's Name: value arguments, and basic auth uses --auth user:password.",
          },
          {
            q: "Why is the token not expanded?",
            a: "The command is plain text. A Bearer token is quoted literally after --auth, so a $ or backtick in the token cannot be interpreted by a shell when you paste the command.",
          },
          {
            q: "Does HTTPie need to be installed?",
            a: "Yes, the copied command runs in a terminal with HTTPie installed. This page itself has no dependency and sends no request.",
          },
        ],
      },
    },
  ],
})
