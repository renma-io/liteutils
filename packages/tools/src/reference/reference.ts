export type ReferenceSetId = "ascii" | "git" | "http-headers"

export interface ReferenceEntry {
  readonly cells: ReadonlyArray<string>
  readonly search: string
}

export interface ReferenceSet {
  readonly id: ReferenceSetId
  readonly title: string
  readonly columns: ReadonlyArray<string>
  readonly entries: ReadonlyArray<ReferenceEntry>
}

const CONTROL_NAMES = [
  ["NUL", "Null"],
  ["SOH", "Start of heading"],
  ["STX", "Start of text"],
  ["ETX", "End of text"],
  ["EOT", "End of transmission"],
  ["ENQ", "Enquiry"],
  ["ACK", "Acknowledge"],
  ["BEL", "Bell"],
  ["BS", "Backspace"],
  ["HT", "Horizontal tab"],
  ["LF", "Line feed"],
  ["VT", "Vertical tab"],
  ["FF", "Form feed"],
  ["CR", "Carriage return"],
  ["SO", "Shift out"],
  ["SI", "Shift in"],
  ["DLE", "Data link escape"],
  ["DC1", "Device control 1"],
  ["DC2", "Device control 2"],
  ["DC3", "Device control 3"],
  ["DC4", "Device control 4"],
  ["NAK", "Negative acknowledge"],
  ["SYN", "Synchronous idle"],
  ["ETB", "End of transmission block"],
  ["CAN", "Cancel"],
  ["EM", "End of medium"],
  ["SUB", "Substitute"],
  ["ESC", "Escape"],
  ["FS", "File separator"],
  ["GS", "Group separator"],
  ["RS", "Record separator"],
  ["US", "Unit separator"],
] as const

const PUNCTUATION_NAMES: Readonly<Record<number, string>> = {
  32: "Space",
  33: "Exclamation mark",
  34: "Quotation mark",
  35: "Number sign",
  36: "Dollar sign",
  37: "Percent sign",
  38: "Ampersand",
  39: "Apostrophe",
  40: "Left parenthesis",
  41: "Right parenthesis",
  42: "Asterisk",
  43: "Plus sign",
  44: "Comma",
  45: "Hyphen-minus",
  46: "Full stop",
  47: "Solidus",
  58: "Colon",
  59: "Semicolon",
  60: "Less-than sign",
  61: "Equals sign",
  62: "Greater-than sign",
  63: "Question mark",
  64: "Commercial at",
  91: "Left square bracket",
  92: "Reverse solidus",
  93: "Right square bracket",
  94: "Circumflex accent",
  95: "Low line",
  96: "Grave accent",
  123: "Left curly bracket",
  124: "Vertical line",
  125: "Right curly bracket",
  126: "Tilde",
  127: "Delete",
}

const asciiName = (code: number, character: string): string => {
  if (code < 32) return CONTROL_NAMES[code]?.[1] ?? "Control"
  if (code === 32) return "Space"
  if (code >= 48 && code <= 57) return `Digit ${character}`
  if (code >= 65 && code <= 90) return `Latin capital letter ${character}`
  if (code >= 97 && code <= 122) return `Latin small letter ${character}`
  return PUNCTUATION_NAMES[code] ?? "Printable character"
}

const asciiCharacter = (code: number): string => {
  if (code < 32) return CONTROL_NAMES[code]?.[0] ?? "CTL"
  if (code === 32) return "SP"
  if (code === 127) return "DEL"
  return String.fromCharCode(code)
}

const asciiEntries = (): ReadonlyArray<ReferenceEntry> =>
  Array.from({ length: 128 }, (_, code) => {
    const character = asciiCharacter(code)
    const name = asciiName(code, String.fromCharCode(code))
    const cells = [
      String(code),
      `0x${code.toString(16).padStart(2, "0").toUpperCase()}`,
      code.toString(2).padStart(8, "0"),
      character,
      name,
    ]
    return { cells, search: cells.join(" ").toLowerCase() }
  })

const GIT_ROWS = [
  ["git init", "Create a new repository in the current folder.", "git init ."],
  [
    "git clone <url>",
    "Copy a remote repository and check out its default branch.",
    "git clone https://example.com/team/repo.git",
  ],
  ["git status", "Show staged, unstaged and untracked changes.", "git status --short"],
  ["git add <path>", "Stage a file or folder for the next commit.", "git add src/"],
  ["git add -p", "Choose hunks interactively before staging.", "git add -p"],
  [
    "git commit -m <msg>",
    "Record the staged changes as one commit.",
    'git commit -m "Fix the empty state"',
  ],
  ["git log --oneline", "List commits, one line each.", "git log --oneline -20"],
  ["git diff", "Compare the working tree with the index.", "git diff -- src/app.ts"],
  ["git diff --staged", "Compare the index with the last commit.", "git diff --staged"],
  ["git branch", "List local branches and mark the current one.", "git branch -vv"],
  ["git switch -c <name>", "Create and check out a branch.", "git switch -c feat/export"],
  ["git switch <name>", "Check out an existing branch.", "git switch main"],
  ["git merge <branch>", "Join another branch into the current one.", "git merge feat/export"],
  ["git rebase <branch>", "Replay local commits on a new base.", "git rebase main"],
  ["git fetch", "Download remote refs without merging.", "git fetch --all --prune"],
  ["git pull", "Fetch and integrate the upstream branch.", "git pull --rebase"],
  ["git push", "Upload local commits to the remote.", "git push -u origin HEAD"],
  ["git remote -v", "List configured remotes and their URLs.", "git remote -v"],
  ["git stash", "Set uncommitted work aside temporarily.", 'git stash push -m "wip"'],
  ["git stash pop", "Restore the most recent stash and drop it.", "git stash pop"],
  ["git restore <path>", "Discard working-tree changes to a path.", "git restore src/app.ts"],
  ["git blame <path>", "Show the last commit and author for each line.", "git blame src/app.ts"],
  ["git show <ref>", "Print a commit, tag or object with its diff.", "git show HEAD"],
  ["git tag -a <name>", "Create an annotated release tag.", 'git tag -a v1.2.0 -m "Release 1.2.0"'],
  ["git revert <ref>", "Create a new commit that undoes an earlier one.", "git revert HEAD"],
  ["git cherry-pick <ref>", "Apply one commit onto the current branch.", "git cherry-pick 3f8ce77"],
  ["git bisect", "Find the commit that introduced a bug by halving history.", "git bisect start"],
  ["git reflog", "Show where HEAD and branches have pointed recently.", "git reflog -20"],
  ["git config --list", "Print the effective configuration.", "git config --list --show-origin"],
  ["git clean -nd", "Preview untracked files that a clean would remove.", "git clean -nd"],
  [
    "git worktree add <path>",
    "Check out a second branch in another folder.",
    "git worktree add ../repo-hotfix main",
  ],
  [
    "git archive <ref>",
    "Write a tree as a tar or zip archive.",
    "git archive --format=zip HEAD -o source.zip",
  ],
  ["git grep <pattern>", "Search tracked files without leaving Git.", "git grep -n TODO"],
  ["git shortlog -sn", "Summarise commits per author.", "git shortlog -sn --all"],
  [
    "git reset --hard <ref>",
    "Move the branch and discard tracked changes. Destructive: check the reflog first.",
    "git reset --hard HEAD~1",
  ],
] as const

const HTTP_ROWS = [
  ["Accept", "Request", "Media types the client can handle.", "Accept: application/json"],
  ["Accept-Encoding", "Request", "Compression the client supports.", "Accept-Encoding: gzip, br"],
  [
    "Accept-Language",
    "Request",
    "Preferred natural languages.",
    "Accept-Language: en-GB, en;q=0.8",
  ],
  [
    "Authorization",
    "Request",
    "Credentials for the request, such as a bearer token.",
    "Authorization: Bearer <token>",
  ],
  ["Cache-Control", "Both", "Freshness and revalidation directives.", "Cache-Control: no-store"],
  ["Connection", "Both", "Connection management for this hop.", "Connection: keep-alive"],
  [
    "Content-Disposition",
    "Response",
    "Whether a body is inline or an attachment.",
    'Content-Disposition: attachment; filename="report.pdf"',
  ],
  ["Content-Encoding", "Both", "How the body is compressed.", "Content-Encoding: br"],
  ["Content-Length", "Both", "Body length in bytes.", "Content-Length: 1042"],
  [
    "Content-Range",
    "Response",
    "Which bytes of a larger resource this body contains.",
    "Content-Range: bytes 0-1023/4096",
  ],
  [
    "Content-Type",
    "Both",
    "The body's media type and parameters.",
    "Content-Type: application/json; charset=utf-8",
  ],
  ["Cookie", "Request", "Cookies previously set for this origin.", "Cookie: session=abc123"],
  [
    "Date",
    "Both",
    "The message creation time in HTTP-date form.",
    "Date: Tue, 08 Dec 2026 12:00:00 GMT",
  ],
  ["ETag", "Response", "An opaque validator for a resource version.", 'ETag: "v42"'],
  ["Expect", "Request", "A request expectation, usually 100-continue.", "Expect: 100-continue"],
  [
    "Forwarded",
    "Request",
    "Proxy-facing client and host information.",
    "Forwarded: for=192.0.2.60;proto=https",
  ],
  ["Host", "Request", "The authority the request targets.", "Host: example.com"],
  [
    "If-Modified-Since",
    "Request",
    "Ask for the body only if it changed after a date.",
    "If-Modified-Since: Tue, 08 Dec 2026 12:00:00 GMT",
  ],
  [
    "If-None-Match",
    "Request",
    "Ask for the body only if the ETag differs.",
    'If-None-Match: "v42"',
  ],
  [
    "Last-Modified",
    "Response",
    "When the resource last changed.",
    "Last-Modified: Tue, 08 Dec 2026 12:00:00 GMT",
  ],
  [
    "Location",
    "Response",
    "The target of a redirect or a created resource.",
    "Location: /reports/42",
  ],
  [
    "Origin",
    "Request",
    "The origin that initiated a cross-origin request.",
    "Origin: https://app.example.com",
  ],
  ["Range", "Request", "Ask for one byte range of a resource.", "Range: bytes=0-1023"],
  [
    "Referer",
    "Request",
    "The page that linked to the requested resource.",
    "Referer: https://example.com/docs",
  ],
  ["Retry-After", "Response", "How long to wait before retrying.", "Retry-After: 120"],
  [
    "Server",
    "Response",
    "Software handling the request. Keep it vague in public.",
    "Server: nginx",
  ],
  [
    "Set-Cookie",
    "Response",
    "Store a cookie in the client.",
    "Set-Cookie: session=abc123; HttpOnly; Secure; SameSite=Lax",
  ],
  [
    "Strict-Transport-Security",
    "Response",
    "Require HTTPS for future visits.",
    "Strict-Transport-Security: max-age=31536000; includeSubDomains",
  ],
  [
    "Transfer-Encoding",
    "Both",
    "How the body is framed on the connection.",
    "Transfer-Encoding: chunked",
  ],
  ["User-Agent", "Request", "The client software identification.", "User-Agent: Liteutils/1.0"],
  ["Vary", "Response", "Which request headers change the response.", "Vary: Accept-Encoding"],
  ["Via", "Both", "Proxies a message passed through.", "Via: 1.1 proxy.example.com"],
  [
    "WWW-Authenticate",
    "Response",
    "The authentication scheme for a 401 response.",
    'WWW-Authenticate: Bearer realm="api"',
  ],
  [
    "X-Content-Type-Options",
    "Response",
    "Stop browsers from sniffing a different type.",
    "X-Content-Type-Options: nosniff",
  ],
  [
    "X-Frame-Options",
    "Response",
    "Control whether the page may be framed.",
    "X-Frame-Options: DENY",
  ],
  ["X-Request-Id", "Both", "A correlation id for logs and traces.", "X-Request-Id: 7f3c9a"],
] as const

const rowsToEntries = (rows: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<ReferenceEntry> =>
  rows.map((cells) => ({ cells, search: cells.join(" ").toLowerCase() }))

export const referenceSet = (value: string): ReferenceSet => {
  if (value === "git") {
    return {
      id: "git",
      title: "Git Command Reference",
      columns: ["Command", "What it does", "Example"],
      entries: rowsToEntries(GIT_ROWS),
    }
  }
  if (value === "http-headers") {
    return {
      id: "http-headers",
      title: "HTTP Headers Reference",
      columns: ["Header", "Direction", "Purpose", "Example"],
      entries: rowsToEntries(HTTP_ROWS),
    }
  }
  return {
    id: "ascii",
    title: "ASCII Table",
    columns: ["Code", "Hex", "Binary", "Char", "Name"],
    entries: asciiEntries(),
  }
}

export const filterEntries = (
  entries: ReadonlyArray<ReferenceEntry>,
  query: string,
): ReadonlyArray<ReferenceEntry> => {
  const tokens = query
    .toLowerCase()
    .split(/\s+/u)
    .filter((token) => token.length > 0)
  if (tokens.length === 0) return entries
  return entries.filter((entry) => tokens.every((token) => entry.search.includes(token)))
}

export const referenceText = (set: ReferenceSet, entries: ReadonlyArray<ReferenceEntry>): string =>
  [set.columns.join(" | "), ...entries.map((entry) => entry.cells.join(" | "))].join("\n")
