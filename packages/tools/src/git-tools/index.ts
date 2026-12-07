import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { buildBranch } from "./branch.ts"
import { buildCommit } from "./commit.ts"
import { parseGithubUrl } from "./github.ts"
import { buildGitignore } from "./gitignore.ts"
import { meta } from "./meta.ts"
import { compareSemVer, parseSemVer, releaseOptions, type SemVer } from "./semver.ts"

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

const errorTitle = (mode: string): string => {
  switch (mode) {
    case "branch":
      return "Check the branch fields."
    case "github":
      return "Check the GitHub URL."
    case "gitignore":
      return "Check the .gitignore selections."
    case "semver":
      return "Check the version."
    default:
      return "Check the commit fields."
  }
}

const errorResult = (mode: string, cause: unknown): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [
    B.notice(
      "error",
      errorTitle(mode),
      cause instanceof Error ? cause.message : "The Git result could not be built.",
    ),
  ],
})

const byteLength = (value: string): number => new TextEncoder().encode(value).length

const commitResult = (values: {
  readonly commitType:
    | "feat"
    | "fix"
    | "docs"
    | "style"
    | "refactor"
    | "perf"
    | "test"
    | "build"
    | "ci"
    | "chore"
    | "revert"
  readonly scope: string
  readonly breaking: boolean
  readonly summary: string
  readonly body: string
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const built = buildCommit({
    type: values.commitType,
    scope: values.scope,
    breaking: values.breaking,
    summary: values.summary,
    body: values.body,
  })
  const bodyLines = built.body.length === 0 ? 0 : built.body.split("\n").length
  return {
    primaryText: built.message,
    blocks: [
      B.code("text", built.message, { fileName: "commit-message.txt" }),
      B.stats([
        ["Header", built.header],
        ["Type", built.type],
        ["Scope", built.scope.length === 0 ? "—" : built.scope],
        ["Breaking", built.breaking ? "Yes (!)" : "No"],
        ["Body", bodyLines === 0 ? "None" : countLabel(bodyLines, "line")],
      ]),
    ],
  }
}

const branchResult = (values: {
  readonly branchType:
    | "feature"
    | "fix"
    | "bugfix"
    | "hotfix"
    | "chore"
    | "docs"
    | "refactor"
    | "release"
    | "experiment"
    | "none"
  readonly ticket: string
  readonly branchDescription: string
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const built = buildBranch({
    type: values.branchType,
    ticket: values.ticket,
    description: values.branchDescription,
  })
  return {
    primaryText: built.branch,
    blocks: [
      B.metric("Branch name", built.branch, { caption: built.command }),
      B.stats([
        ["Type", built.type === "none" ? "No prefix" : built.type],
        ["Ticket", built.ticket.length === 0 ? "—" : built.ticket],
        ["Slug", built.description],
        ["Size", `${byteLength(built.branch)} bytes`],
      ]),
      B.code("text", built.branch, { fileName: "branch-name.txt" }),
      B.code("text", `${built.command}\n`, { fileName: "git-switch.sh" }),
    ],
  }
}

const githubResult = (values: {
  readonly githubUrl: string
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const resource = parseGithubUrl(values.githubUrl)
  const stats: Array<readonly [string, string]> = [
    ["Owner", resource.owner],
    ["Repository", resource.repo],
    ["Type", resource.type],
    ["Ref", resource.ref ?? "—"],
    ["Path", resource.path ?? "—"],
  ]
  if (resource.number !== undefined) stats.push(["Number", String(resource.number)])
  const receipt = [
    `Type: ${resource.type}`,
    `Owner: ${resource.owner}`,
    `Repository: ${resource.repo}`,
    ...(resource.ref === undefined ? [] : [`Ref: ${resource.ref}`]),
    ...(resource.path === undefined ? [] : [`Path: ${resource.path}`]),
    ...(resource.number === undefined ? [] : [`Number: ${resource.number}`]),
    "",
    ...resource.links.map((link) => `${link.label}: ${link.url}`),
  ].join("\n")
  return {
    primaryText: resource.summary,
    blocks: [
      B.metric("Type", resource.type, { caption: resource.summary }),
      B.stats(stats),
      B.table(
        [{ label: "Useful link" }, { label: "URL" }],
        resource.links.map((link) => [link.label, link.url]),
        { title: "Links", csvName: "github-links.csv" },
      ),
      B.code("text", receipt, { fileName: "github-url.txt" }),
    ],
  }
}

const gitignoreResult = (values: {
  readonly templates: string
  readonly customRules: string
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const built = buildGitignore(values)
  const names =
    built.selected.length === 0
      ? "Custom rules only"
      : built.selected.map((template) => template.label).join(", ")
  return {
    primaryText: built.content,
    blocks: [
      B.metric("Rules", String(built.ruleCount), {
        caption: `${countLabel(built.selected.length, "template")} · ${names}`,
      }),
      B.stats([
        ["Templates", String(built.selected.length)],
        ["Rules", String(built.ruleCount)],
        ["Size", `${built.byteCount} B`],
      ]),
      B.code("text", built.content, { fileName: ".gitignore" }),
    ],
  }
}

const semverStats = (version: SemVer): Array<readonly [string, string]> => [
  ["Major", version.major.toString()],
  ["Minor", version.minor.toString()],
  ["Patch", version.patch.toString()],
  ["Pre-release", version.prerelease.length === 0 ? "—" : version.prerelease.join(".")],
  ["Build metadata", version.build.length === 0 ? "—" : version.build.join(".")],
]

const semverResult = (values: {
  readonly version: string
  readonly compareVersion: string
  readonly semverView: "calculate" | "parse"
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const version = parseSemVer(values.version)
  if (values.semverView === "parse") {
    const json = {
      version: version.version,
      major: version.major.toString(),
      minor: version.minor.toString(),
      patch: version.patch.toString(),
      prerelease: version.prerelease,
      build: version.build,
    }
    return {
      primaryText: version.version,
      blocks: [
        B.metric("Parsed version", version.version, {
          caption: version.hadPrefix
            ? "Leading v removed · strict SemVer 2.0.0"
            : "Strict SemVer 2.0.0",
        }),
        B.stats(semverStats(version)),
        B.code("json", `${JSON.stringify(json, null, 2)}\n`, {
          fileName: "semver.json",
        }),
      ],
    }
  }

  if (values.compareVersion.trim().length === 0) {
    throw new Error("Enter a second version to compare with.")
  }
  const other = parseSemVer(values.compareVersion)
  const order = compareSemVer(version, other)
  const symbol = order < 0 ? "<" : order > 0 ? ">" : "="
  const label =
    order < 0 ? "Lower precedence" : order > 0 ? "Higher precedence" : "Equal precedence"
  const comparison = `${version.version} ${symbol} ${other.version}`
  const releases = releaseOptions(version)
  return {
    primaryText: comparison,
    blocks: [
      B.metric("Comparison", comparison, {
        caption: `${label}${order === 0 ? " · build metadata ignored" : ""}`,
      }),
      B.stats(semverStats(version)),
      B.table(
        [{ label: "Release" }, { label: "Next version", align: "end" }],
        releases.map((release) => [release.label, release.version]),
        { title: "Next versions", csvName: "semver-next-versions.csv" },
      ),
      B.code(
        "text",
        `${releases.map((release) => `${release.type}: ${release.version}`).join("\n")}\n`,
        { fileName: "semver-next-versions.txt" },
      ),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      switch (values.mode) {
        case "commit":
          return commitResult(values)
        case "branch":
          return branchResult(values)
        case "github":
          return githubResult(values)
        case "gitignore":
          return gitignoreResult(values)
        case "semver":
          return semverResult(values)
        default: {
          const exhaustive: never = values.mode
          return exhaustive
        }
      }
    } catch (cause) {
      return errorResult(values.mode, cause)
    }
  },
})
