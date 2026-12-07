/**
 * Conventional Commits v1.0.0 message builder.
 *
 * Scope is kept as typed but validated against the punctuation that appears in
 * real monorepos. The summary is forced to one line; the body keeps its own
 * paragraphs and is separated from the header by one blank line.
 */

export const COMMIT_TYPES = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert",
] as const

export type CommitType = (typeof COMMIT_TYPES)[number]

export const COMMIT_TYPE_LABELS: Readonly<Record<CommitType, string>> = {
  feat: "feat — new feature",
  fix: "fix — bug fix",
  docs: "docs — documentation",
  style: "style — formatting",
  refactor: "refactor — code change",
  perf: "perf — performance",
  test: "test — tests",
  build: "build — build system",
  ci: "ci — continuous integration",
  chore: "chore — maintenance",
  revert: "revert — undo a change",
}

export interface CommitInput {
  readonly type: CommitType
  readonly scope: string
  readonly breaking: boolean
  readonly summary: string
  readonly body: string
}

export interface CommitMessage {
  readonly message: string
  readonly header: string
  readonly type: CommitType
  readonly scope: string
  readonly breaking: boolean
  readonly body: string
}

const SCOPE_PATTERN = /^(?:[A-Za-z0-9][A-Za-z0-9._/-]*|\*)$/u

const normalizeBody = (raw: string): string =>
  raw
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim()

export const buildCommit = (input: CommitInput): CommitMessage => {
  if (!(COMMIT_TYPES as ReadonlyArray<string>).includes(input.type)) {
    throw new Error(`"${input.type}" is not a Conventional Commit type.`)
  }
  const summary = input.summary.trim().replace(/\s+/gu, " ")
  if (summary.length === 0) {
    throw new Error("Add a summary such as “add OAuth PKCE token refresh”.")
  }
  const scope = input.scope.trim()
  if (scope.length > 0 && !SCOPE_PATTERN.test(scope)) {
    throw new Error(
      "Scope may use letters, digits, dots, underscores, slashes or hyphens, and must start with a letter or digit.",
    )
  }
  const body = normalizeBody(input.body)
  const header = `${input.type}${scope.length === 0 ? "" : `(${scope})`}${input.breaking ? "!" : ""}: ${summary}`
  return {
    message: body.length === 0 ? header : `${header}\n\n${body}`,
    header,
    type: input.type,
    scope,
    breaking: input.breaking,
    body,
  }
}
