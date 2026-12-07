import { describe, expect, it } from "vitest"
import type {
  CodeBlock,
  MetricBlock,
  NoticeBlock,
  StatsBlock,
  TableBlock,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { buildBranch } from "./branch.ts"
import { buildCommit } from "./commit.ts"
import { parseGithubUrl } from "./github.ts"
import { buildGitignore } from "./gitignore.ts"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { compareSemVer, incrementSemVer, parseSemVer, releaseOptions } from "./semver.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const statValue = (stats: StatsBlock, label: string): string =>
  stats.items.find((item) => item.label === label)?.value ?? ""

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const codesOf = (blocks: ReadonlyArray<{ readonly kind: string }>): ReadonlyArray<CodeBlock> =>
  blocks.filter((candidate): candidate is CodeBlock => candidate.kind === "code")

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block as NoticeBlock
}

describe("git-tools", () => {
  it("ships the exact six inventory presets with developer category and empty alsoIn", () => {
    expect(definition.meta).toBe(meta)
    expect(meta).toMatchObject({
      id: "git-tools",
      kind: "compute",
      layout: "form",
      icon: "code",
      output: "text",
    })
    expect(meta).not.toHaveProperty("nondeterministic")
    expect(meta.presets).toHaveLength(6)
    expect(
      meta.presets.map((preset) => ({
        slug: preset.slug,
        name: preset.name,
        category: preset.category,
        alsoIn: preset.alsoIn,
        locked: preset.locked,
      })),
    ).toEqual([
      {
        slug: "conventional-commit",
        name: "Conventional Commit Builder",
        category: "developer",
        alsoIn: [],
        locked: { mode: "commit" },
      },
      {
        slug: "git-branch-name",
        name: "Git Branch Name Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "branch" },
      },
      {
        slug: "github-url-parser",
        name: "GitHub URL Parser",
        category: "developer",
        alsoIn: [],
        locked: { mode: "github" },
      },
      {
        slug: "gitignore-generator",
        name: "Gitignore Generator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "gitignore" },
      },
      {
        slug: "semver-calculator",
        name: "SemVer Calculator",
        category: "developer",
        alsoIn: [],
        locked: { mode: "semver", semverView: "calculate" },
      },
      {
        slug: "semver-parser",
        name: "SemVer Parser",
        category: "developer",
        alsoIn: [],
        locked: { mode: "semver", semverView: "parse" },
      },
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("produces a default answer for every preset", () => {
    const results = runPresetDefaults(definition, { locale: "en-US" })
    expect(results).toHaveLength(6)
    expect(results[0]?.primaryText).toBe(
      "feat(auth): add OAuth PKCE token refresh\n\nKeep refresh tokens scoped to the requesting client.",
    )
    expect(results[1]?.primaryText).toBe("feature/PK-412-add-sql-and-yaml-formatters")
    expect(results[2]?.primaryText).toBe("vercel/next.js@canary/package.json")
    expect(results[3]?.primaryText).toContain("# Node.js\nnode_modules/")
    expect(results[3]?.primaryText).toContain("# Custom rules\n*.log\n.cache/\n")
    expect(results[4]?.primaryText).toBe("1.4.2-beta.1+build.42 < 1.4.2")
    expect(results[5]?.primaryText).toBe("1.4.2-beta.1+build.42")
  })

  it("keeps every mode field behind its locked mode", () => {
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "commit" })
    expect(meta.fields.commitType).toMatchObject({
      type: "choice",
      default: "feat",
      visibleWhen: { field: "mode", is: ["commit"] },
    })
    expect(meta.fields.scope).toMatchObject({
      type: "text",
      default: "auth",
      visibleWhen: { field: "mode", is: ["commit"] },
    })
    expect(meta.fields.breaking).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.summary).toMatchObject({
      type: "text",
      default: "add OAuth PKCE token refresh",
    })
    expect(meta.fields.body).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.branchType).toMatchObject({
      type: "choice",
      default: "feature",
      visibleWhen: { field: "mode", is: ["branch"] },
    })
    expect(meta.fields.ticket).toMatchObject({ type: "text", default: "PK-412" })
    expect(meta.fields.branchDescription).toMatchObject({
      type: "text",
      default: "Add SQL & YAML formatters",
    })
    expect(meta.fields.githubUrl).toMatchObject({
      type: "text",
      default: "https://github.com/vercel/next.js/blob/canary/package.json",
      visibleWhen: { field: "mode", is: ["github"] },
    })
    expect(meta.fields.githubUrl).not.toHaveProperty("primary")
    expect(meta.fields.templates).toMatchObject({
      type: "text",
      default: "Node.js, macOS, VS Code",
      visibleWhen: { field: "mode", is: ["gitignore"] },
    })
    expect(meta.fields.customRules).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.version).toMatchObject({
      type: "text",
      default: "1.4.2-beta.1+build.42",
      visibleWhen: { field: "mode", is: ["semver"] },
    })
    expect(meta.fields.semverView).toMatchObject({
      type: "choice",
      default: "calculate",
      visibleWhen: { field: "mode", is: ["semver"] },
    })
    expect(meta.fields.compareVersion).toMatchObject({
      type: "text",
      default: "1.4.2",
      visibleWhen: { field: "semverView", is: ["calculate"] },
    })
  })

  it("builds a conventional commit header, body and breaking marker", () => {
    const plain = buildCommit({
      type: "feat",
      scope: "auth",
      breaking: false,
      summary: "  add   OAuth PKCE token refresh  ",
      body: "Line one\r\nLine two   \r\n\r\nLast",
    })
    expect(plain.header).toBe("feat(auth): add OAuth PKCE token refresh")
    expect(plain.message).toBe(
      "feat(auth): add OAuth PKCE token refresh\n\nLine one\nLine two\n\nLast",
    )

    const breaking = buildCommit({
      type: "refactor",
      scope: "",
      breaking: true,
      summary: "drop legacy cookies",
      body: "",
    })
    expect(breaking.header).toBe("refactor!: drop legacy cookies")
    expect(breaking.message).toBe("refactor!: drop legacy cookies")
  })

  it("returns a commit notice for an empty summary or an invalid scope", () => {
    const empty = computeWith(definition, { summary: "  " })
    expect(noticeOf(empty.blocks)).toMatchObject({
      tone: "error",
      title: "Check the commit fields.",
    })
    expect(noticeOf(empty.blocks).body).toBe(
      "Add a summary such as “add OAuth PKCE token refresh”.",
    )

    const badScope = computeWith(definition, { scope: "auth api" })
    expect(noticeOf(badScope.blocks).body).toContain("Scope may use")
  })

  it("renders the commit message and its stats", () => {
    const result = computeWith(definition, {
      mode: "commit",
      commitType: "fix",
      scope: "parser",
      breaking: true,
      summary: "reject empty input",
      body: "The parser now explains the fix.",
    })
    expect(result.primaryText).toBe(
      "fix(parser)!: reject empty input\n\nThe parser now explains the fix.",
    )
    expect(codeOf(result.blocks).fileName).toBe("commit-message.txt")
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "Header")).toBe("fix(parser)!: reject empty input")
    expect(statValue(stats, "Breaking")).toBe("Yes (!)")
    expect(statValue(stats, "Body")).toBe("1 line")
  })

  it("normalizes a branch name, ticket and switch command", () => {
    const result = computeWith(definition, {
      mode: "branch",
      branchType: "feature",
      ticket: "pk-412",
      branchDescription: "Add SQL & YAML formatters",
    })
    expect(result.primaryText).toBe("feature/PK-412-add-sql-and-yaml-formatters")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Branch name",
      value: "feature/PK-412-add-sql-and-yaml-formatters",
      caption: "git switch -c feature/PK-412-add-sql-and-yaml-formatters",
    })
    const codes = codesOf(result.blocks)
    expect(codes[0]?.fileName).toBe("branch-name.txt")
    expect(codes[1]?.code).toBe("git switch -c feature/PK-412-add-sql-and-yaml-formatters\n")
  })

  it("folds accents and supports no prefix or ticket", () => {
    const folded = buildBranch({
      type: "none",
      ticket: "",
      description: "Crème brûlée & café",
    })
    expect(folded.branch).toBe("creme-brulee-and-cafe")
    expect(folded.command).toBe("git switch -c creme-brulee-and-cafe")

    const ticket = buildBranch({
      type: "hotfix",
      ticket: "#pk 42",
      description: "Fix   LOGIN",
    })
    expect(ticket.branch).toBe("hotfix/PK-42-fix-login")
  })

  it("rejects an empty description, a punctuation-only ticket and an overlong ref", () => {
    const empty = computeWith(definition, {
      mode: "branch",
      branchDescription: "!!!",
    })
    expect(noticeOf(empty.blocks)).toMatchObject({
      tone: "error",
      title: "Check the branch fields.",
      body: "Add a description with at least one letter or number.",
    })

    const ticket = computeWith(definition, {
      mode: "branch",
      ticket: "!!!",
    })
    expect(noticeOf(ticket.blocks).body).toBe("Ticket needs at least one letter or digit.")

    const long = computeWith(definition, {
      mode: "branch",
      branchDescription: "a".repeat(300),
    })
    expect(noticeOf(long.blocks).body).toBe(
      "The branch name is longer than Git's 255-byte ref limit.",
    )
  })

  it("parses a GitHub file URL and composes its useful links", () => {
    const result = computeWith(definition, { mode: "github" })
    expect(result.primaryText).toBe("vercel/next.js@canary/package.json")
    expect(metricOf(result.blocks)).toMatchObject({ label: "Type", value: "File" })
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "Owner")).toBe("vercel")
    expect(statValue(stats, "Repository")).toBe("next.js")
    expect(statValue(stats, "Ref")).toBe("canary")
    expect(statValue(stats, "Path")).toBe("package.json")
    const table = tableOf(result.blocks)
    expect(table.rows).toContainEqual([
      "Raw file",
      "https://raw.githubusercontent.com/vercel/next.js/canary/package.json",
    ])
    expect(table.rows).toContainEqual([
      "Archive ZIP",
      "https://github.com/vercel/next.js/archive/canary.zip",
    ])
    expect(codeOf(result.blocks).fileName).toBe("github-url.txt")
  })

  it("parses repository, tree, raw, issue, pull, commit, release, compare and gist URLs", () => {
    const repository = parseGithubUrl("https://github.com/vercel/next.js.git")
    expect(repository).toMatchObject({ type: "Repository", owner: "vercel", repo: "next.js" })

    const tree = parseGithubUrl("https://github.com/vercel/next.js/tree/canary/docs")
    expect(tree).toMatchObject({
      type: "Directory",
      ref: "canary",
      path: "docs",
      summary: "vercel/next.js@canary/docs",
    })

    const raw = parseGithubUrl(
      "https://raw.githubusercontent.com/vercel/next.js/canary/docs/readme.md",
    )
    expect(raw).toMatchObject({
      type: "File",
      ref: "canary",
      path: "docs/readme.md",
    })

    const issue = parseGithubUrl("https://github.com/vercel/next.js/issues/123")
    expect(issue).toMatchObject({ type: "Issue", number: 123 })

    const pull = parseGithubUrl("https://github.com/vercel/next.js/pull/456")
    expect(pull).toMatchObject({ type: "Pull request", number: 456 })
    expect(pull.links).toContainEqual({
      label: "Patch file",
      url: "https://github.com/vercel/next.js/pull/456.patch",
    })

    const commit = parseGithubUrl("https://github.com/vercel/next.js/commit/abc123")
    expect(commit).toMatchObject({ type: "Commit", ref: "abc123" })

    const release = parseGithubUrl("https://github.com/vercel/next.js/releases/tag/v15.0.0")
    expect(release).toMatchObject({ type: "Release", ref: "v15.0.0" })
    expect(release.links).toContainEqual({
      label: "Archive ZIP",
      url: "https://github.com/vercel/next.js/archive/v15.0.0.zip",
    })

    const compare = parseGithubUrl("https://github.com/vercel/next.js/compare/main...canary")
    expect(compare).toMatchObject({ type: "Compare", ref: "main...canary" })
    expect(compare.links.map((link) => link.label)).not.toContain("Archive ZIP")

    const gist = parseGithubUrl("https://gist.github.com/ada/abc123")
    expect(gist).toMatchObject({
      type: "Gist",
      owner: "ada",
      repo: "abc123",
      summary: "gist:ada/abc123",
    })
  })

  it("accepts bare github.com, scp SSH and ssh:// clone URLs", () => {
    const bare = parseGithubUrl("github.com/ada/lovelace")
    expect(bare).toMatchObject({ type: "Repository", owner: "ada", repo: "lovelace" })

    const scp = parseGithubUrl("git@github.com:ada/lovelace.git")
    expect(scp).toMatchObject({ type: "Repository", owner: "ada", repo: "lovelace" })

    const ssh = parseGithubUrl("ssh://git@github.com/ada/lovelace.git")
    expect(ssh).toMatchObject({ type: "Repository", owner: "ada", repo: "lovelace" })
  })

  it("decodes percent-encoded path segments without a network call", () => {
    const result = parseGithubUrl(
      "https://github.com/ada/lovelace/blob/main/docs/Notes%20%26%20plans.md",
    )
    expect(result.path).toBe("docs/Notes & plans.md")
    expect(result.links).toContainEqual({
      label: "Raw file",
      url: "https://raw.githubusercontent.com/ada/lovelace/main/docs/Notes & plans.md",
    })
  })

  it("rejects a non-GitHub host, a missing repository and a pathless blob", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ["https://gitlab.com/ada/lovelace", /not a GitHub host/u],
      ["not a url", /not a URL/u],
      ["https://github.com/ada", /needs an owner and a repository/u],
      ["https://github.com/ada/lovelace/blob/main", /needs a file path/u],
      ["https://github.com/-ada/lovelace", /not a valid GitHub owner/u],
      ["https://github.com/ada/.git", /not a valid GitHub repository/u],
      ["https://github.com/ada/lovelace/issues/nope", /needs a positive number/u],
      ["https://github.com/ada/lovelace/releases/tag", /needs a tag/u],
      ["https://github.com/ada/lovelace/commit", /needs a commit SHA/u],
    ]
    for (const [githubUrl, pattern] of cases) {
      const result = computeWith(definition, { mode: "github", githubUrl })
      expect(noticeOf(result.blocks).body, githubUrl).toMatch(pattern)
    }
  })

  it("builds the default gitignore with stable sections and a trailing newline", () => {
    const result = computeWith(definition, { mode: "gitignore" })
    const content = result.primaryText ?? ""
    expect(content.startsWith("# Node.js\nnode_modules/\n")).toBe(true)
    expect(content).toContain("\n\n# macOS\n.DS_Store\n")
    expect(content).toContain("\n\n# VS Code\n.vscode/*\n")
    expect(content.endsWith("\n\n# Custom rules\n*.log\n.cache/\n")).toBe(true)
    expect(metricOf(result.blocks)).toMatchObject({ label: "Rules", value: "20" })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Templates", value: "3" },
      { label: "Rules", value: "20" },
      { label: "Size", value: "286 B" },
    ])
    expect(codeOf(result.blocks).fileName).toBe(".gitignore")
  })

  it("matches template aliases, deduplicates them and keeps library order", () => {
    const result = buildGitignore({
      templates: "vscode, py, nodejs, VS Code",
      customRules: "",
    })
    expect(result.selected.map((template) => template.label)).toEqual([
      "Node.js",
      "Python",
      "VS Code",
    ])
    expect(result.content.startsWith("# Node.js\n")).toBe(true)
    expect(result.content).toContain("\n\n# Python\n")
    expect(
      result.content.endsWith(
        "\n\n# VS Code\n.vscode/*\n!.vscode/extensions.json\n!.vscode/settings.json\n",
      ),
    ).toBe(true)
  })

  it("supports custom rules alone and rejects an empty or unknown selection", () => {
    const custom = buildGitignore({ templates: "", customRules: "*.tmp\nbuild/" })
    expect(custom.selected).toEqual([])
    expect(custom.content).toBe("# Custom rules\n*.tmp\nbuild/\n")
    expect(custom.ruleCount).toBe(2)

    const empty = computeWith(definition, {
      mode: "gitignore",
      templates: "",
      customRules: "  \n",
    })
    expect(noticeOf(empty.blocks).body).toBe("Choose at least one template or add a custom rule.")

    const unknown = computeWith(definition, {
      mode: "gitignore",
      templates: "Node.js, Assembly",
    })
    expect(noticeOf(unknown.blocks).body).toContain('Unknown .gitignore template "Assembly".')
    expect(noticeOf(unknown.blocks).body).toContain("Node.js")
  })

  it("parses strict SemVer parts and accepts one leading v", () => {
    const version = parseSemVer("v1.4.2-beta.1+build.42")
    expect(version).toMatchObject({
      version: "1.4.2-beta.1+build.42",
      major: 1n,
      minor: 4n,
      patch: 2n,
      prerelease: ["beta", "1"],
      build: ["build", "42"],
      hadPrefix: true,
    })

    const result = computeWith(definition, {
      mode: "semver",
      semverView: "parse",
      version: "v1.4.2-beta.1+build.42",
    })
    expect(result.primaryText).toBe("1.4.2-beta.1+build.42")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Parsed version",
      value: "1.4.2-beta.1+build.42",
      caption: "Leading v removed · strict SemVer 2.0.0",
    })
    expect(codeOf(result.blocks).fileName).toBe("semver.json")
    expect(codeOf(result.blocks).code).toContain('"major": "1"')
  })

  it("rejects malformed SemVer strings with clear messages", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ["", /Enter a semantic version/u],
      ["v", /needs a version after it/u],
      ["1.2", /exactly major.minor.patch/u],
      ["01.2.3", /Major must be zero/u],
      ["1.02.3", /Minor must be zero/u],
      ["1.2.03", /Patch must be zero/u],
      ["1.2.3-01", /cannot have leading zeros/u],
      ["1.2.3-", /must not be empty/u],
      ["1.2.3+", /must not be empty/u],
      ["1.2.3-alpha..1", /must use letters/u],
      ["1.2.3+bad_meta", /must use letters/u],
      ["1.2.3.4", /exactly major.minor.patch/u],
    ]
    for (const [version, pattern] of cases) {
      const result = computeWith(definition, {
        mode: "semver",
        semverView: "parse",
        version,
      })
      expect(noticeOf(result.blocks).body, version).toMatch(pattern)
    }
  })

  it("allows leading zeros in build metadata", () => {
    expect(parseSemVer("1.2.3+001.alpha").build).toEqual(["001", "alpha"])
  })

  it("follows the SemVer 2.0.0 precedence example chain", () => {
    const chain = [
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
    ].map((version) => parseSemVer(version))
    for (let index = 0; index < chain.length - 1; index += 1) {
      const left = chain[index]
      const right = chain[index + 1]
      if (left === undefined || right === undefined) throw new Error("missing chain entry")
      expect(compareSemVer(left, right), `${left.version} < ${right.version}`).toBe(-1)
      expect(compareSemVer(right, left), `${right.version} > ${left.version}`).toBe(1)
    }
  })

  it("ignores build metadata and compares huge numbers exactly", () => {
    const first = parseSemVer("1.0.0+build.1")
    const second = parseSemVer("1.0.0+build.2")
    expect(compareSemVer(first, second)).toBe(0)

    const huge = parseSemVer("9007199254740993.0.0")
    expect(compareSemVer(huge, parseSemVer("9007199254740992.0.0"))).toBe(1)
    expect(incrementSemVer(huge, "patch")).toBe("9007199254740993.0.1")
  })

  it("increments every release type with npm-compatible prerelease rules", () => {
    const version = parseSemVer("1.4.2-beta.1+build.42")
    expect(releaseOptions(version)).toEqual([
      { type: "major", label: "Major", version: "2.0.0" },
      { type: "minor", label: "Minor", version: "1.5.0" },
      { type: "patch", label: "Patch", version: "1.4.2" },
      { type: "premajor", label: "Pre-major", version: "2.0.0-alpha.0" },
      { type: "preminor", label: "Pre-minor", version: "1.5.0-alpha.0" },
      { type: "prepatch", label: "Pre-patch", version: "1.4.3-alpha.0" },
      { type: "prerelease", label: "Prerelease", version: "1.4.2-beta.2" },
      { type: "release", label: "Release (drop prerelease)", version: "1.4.2" },
    ])

    const release = parseSemVer("1.2.3")
    expect(incrementSemVer(release, "patch")).toBe("1.2.4")
    expect(incrementSemVer(release, "minor")).toBe("1.3.0")
    expect(incrementSemVer(release, "major")).toBe("2.0.0")
    expect(incrementSemVer(release, "prerelease")).toBe("1.2.4-alpha.0")
    expect(incrementSemVer(parseSemVer("1.2.3-beta"), "prerelease")).toBe("1.2.3-beta.0")
    expect(incrementSemVer(parseSemVer("1.2.0-beta"), "minor")).toBe("1.2.0")
    expect(incrementSemVer(parseSemVer("1.0.0-beta"), "major")).toBe("1.0.0")
  })

  it("renders the comparison and every next version", () => {
    const result = computeWith(definition, {
      mode: "semver",
      semverView: "calculate",
      version: "1.4.2-beta.1+build.42",
      compareVersion: "1.4.2",
    })
    expect(result.primaryText).toBe("1.4.2-beta.1+build.42 < 1.4.2")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Comparison",
      value: "1.4.2-beta.1+build.42 < 1.4.2",
      caption: "Lower precedence",
    })
    const table = tableOf(result.blocks)
    expect(table.rows).toHaveLength(8)
    expect(table.rows).toContainEqual(["Major", "2.0.0"])
    expect(table.rows).toContainEqual(["Patch", "1.4.2"])
    expect(table.rows).toContainEqual(["Prerelease", "1.4.2-beta.2"])
    expect(codeOf(result.blocks).fileName).toBe("semver-next-versions.txt")
  })

  it("compares equal precedence, higher precedence and an empty comparison", () => {
    const equal = computeWith(definition, {
      mode: "semver",
      semverView: "calculate",
      version: "1.0.0+one",
      compareVersion: "1.0.0+two",
    })
    expect(metricOf(equal.blocks)).toMatchObject({
      value: "1.0.0+one = 1.0.0+two",
      caption: "Equal precedence · build metadata ignored",
    })

    const higher = computeWith(definition, {
      mode: "semver",
      semverView: "calculate",
      version: "2.0.0",
      compareVersion: "1.9.9",
    })
    expect(higher.primaryText).toBe("2.0.0 > 1.9.9")

    const empty = computeWith(definition, {
      mode: "semver",
      semverView: "calculate",
      compareVersion: "  ",
    })
    expect(noticeOf(empty.blocks).body).toBe("Enter a second version to compare with.")
  })
})
