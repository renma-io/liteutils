/**
 * Git branch name normalisation.
 *
 * Descriptions are accent-folded, lowercased and reduced to kebab-case. A
 * ticket is upper-cased and kept in its usual `PK-412` shape. The final ref is
 * checked against the rules `git check-ref-format` applies, so the copyable
 * `git switch -c` command cannot produce a ref Git rejects.
 */

export const BRANCH_TYPES = [
  ["feature", "feature"],
  ["fix", "fix"],
  ["bugfix", "bugfix"],
  ["hotfix", "hotfix"],
  ["chore", "chore"],
  ["docs", "docs"],
  ["refactor", "refactor"],
  ["release", "release"],
  ["experiment", "experiment"],
  ["none", "none"],
] as const

export type BranchType = (typeof BRANCH_TYPES)[number][0]

export interface BranchInput {
  readonly type: BranchType
  readonly ticket: string
  readonly description: string
}

export interface BranchName {
  readonly branch: string
  readonly command: string
  readonly type: BranchType
  readonly ticket: string
  readonly description: string
}

const ASCII_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/ß/gu, "ss"],
  [/Æ/gu, "AE"],
  [/æ/gu, "ae"],
  [/Œ/gu, "OE"],
  [/œ/gu, "oe"],
  [/Ø/gu, "O"],
  [/ø/gu, "o"],
  [/Ł/gu, "L"],
  [/ł/gu, "l"],
  [/Đ/gu, "D"],
  [/đ/gu, "d"],
  [/Ð/gu, "D"],
  [/ð/gu, "d"],
  [/Þ/gu, "Th"],
  [/þ/gu, "th"],
]

const asciiFold = (value: string): string => {
  let folded = value
  for (const [pattern, replacement] of ASCII_REPLACEMENTS) {
    folded = folded.replace(pattern, replacement)
  }
  return folded.normalize("NFKD").replace(/\p{M}/gu, "")
}

const kebab = (value: string): string =>
  asciiFold(value)
    .toLocaleLowerCase()
    .replace(/&/gu, " and ")
    .replace(/['’]/gu, "")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .replace(/-{2,}/gu, "-")

const normalizeTicket = (raw: string): string => {
  const ticket = raw
    .trim()
    .replace(/^#+/u, "")
    .toUpperCase()
    .replace(/[\s_]+/gu, "-")
    .replace(/[^A-Z0-9-]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .replace(/-{2,}/gu, "-")
  if (raw.trim().length > 0 && ticket.length === 0) {
    throw new Error("Ticket needs at least one letter or digit.")
  }
  return ticket
}

const FORBIDDEN_REF_CHARACTERS = new Set(["~", "^", ":", "?", "*", "[", "\\"])

const hasForbiddenRefCharacter = (branch: string): boolean => {
  for (let index = 0; index < branch.length; index += 1) {
    const character = branch[index] ?? ""
    const code = character.charCodeAt(0)
    if (code <= 0x20 || code === 0x7f || FORBIDDEN_REF_CHARACTERS.has(character)) {
      return true
    }
  }
  return false
}

const validateRef = (branch: string): void => {
  if (branch.length === 0) throw new Error("The branch name is empty.")
  if (new TextEncoder().encode(branch).length > 255) {
    throw new Error("The branch name is longer than Git's 255-byte ref limit.")
  }
  if (
    branch === "@" ||
    branch.startsWith("/") ||
    branch.endsWith("/") ||
    branch.startsWith(".") ||
    branch.endsWith(".") ||
    branch.includes("..") ||
    branch.includes("@{") ||
    branch.includes("//") ||
    branch.endsWith(".lock") ||
    hasForbiddenRefCharacter(branch) ||
    branch
      .split("/")
      .some((part) => part.length === 0 || part.startsWith(".") || part.endsWith(".lock"))
  ) {
    throw new Error("The generated name is not a valid Git branch ref.")
  }
}

export const buildBranch = (input: BranchInput): BranchName => {
  const description = kebab(input.description)
  if (description.length === 0) {
    throw new Error("Add a description with at least one letter or number.")
  }
  const ticket = normalizeTicket(input.ticket)
  const prefix = input.type === "none" ? "" : `${input.type}/`
  const suffix = ticket.length === 0 ? description : `${ticket}-${description}`
  const branch = `${prefix}${suffix}`
  validateRef(branch)
  return {
    branch,
    command: `git switch -c ${branch}`,
    type: input.type,
    ticket,
    description,
  }
}
