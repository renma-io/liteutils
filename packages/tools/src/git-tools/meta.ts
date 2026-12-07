import { F, defineMeta } from "@liteutils/toolkit"
import { BRANCH_TYPES } from "./branch.ts"
import { COMMIT_TYPE_LABELS, COMMIT_TYPES } from "./commit.ts"

const MODE_OPTIONS = [
  ["commit", "Conventional commit"],
  ["branch", "Branch name"],
  ["github", "GitHub URL"],
  ["gitignore", "Gitignore"],
  ["semver", "SemVer"],
] as const

const COMMIT_TYPE_OPTIONS = COMMIT_TYPES.map((type) => [type, COMMIT_TYPE_LABELS[type]] as const)

const SEMVER_VIEW_OPTIONS = [
  ["calculate", "Calculate and compare"],
  ["parse", "Parse parts"],
] as const

/**
 * One compute implementation serves the six inventory Git tools. Every preset
 * locks its mode, so a page shows only its own controls. The SemVer pages share
 * `mode: "semver"` and split on the locked `semverView` value.
 */
export const meta = defineMeta({
  id: "git-tools",
  kind: "compute",
  layout: "form",
  icon: "code",
  output: "text",
  fields: {
    mode: F.choice("Mode", "commit", MODE_OPTIONS),
    commitType: F.choice("Type", "feat", COMMIT_TYPE_OPTIONS, {
      visibleWhen: { field: "mode", is: ["commit"] },
    }),
    scope: F.text("Scope (optional)", "auth", {
      placeholder: "auth",
      hint: "Letters, digits, dots, underscores, slashes and hyphens; leave empty for no scope.",
      visibleWhen: { field: "mode", is: ["commit"] },
    }),
    breaking: F.toggle("Breaking change", false, {
      hint: "Adds ! before the colon and marks the commit as a breaking change.",
      visibleWhen: { field: "mode", is: ["commit"] },
    }),
    summary: F.text("Summary", "add OAuth PKCE token refresh", {
      placeholder: "add OAuth PKCE token refresh",
      hint: "One line, imperative mood, no trailing period required.",
      visibleWhen: { field: "mode", is: ["commit"] },
    }),
    body: F.text("Body (optional)", "Keep refresh tokens scoped to the requesting client.", {
      multiline: true,
      placeholder: "Explain why the change is needed",
      hint: "Kept after one blank line. Line endings are normalised and trailing spaces removed.",
      visibleWhen: { field: "mode", is: ["commit"] },
    }),
    branchType: F.choice("Branch type", "feature", BRANCH_TYPES, {
      visibleWhen: { field: "mode", is: ["branch"] },
    }),
    ticket: F.text("Ticket (optional)", "PK-412", {
      placeholder: "PK-412",
      hint: "Upper-cased and kept as PK-412. A leading # is removed; spaces and underscores become hyphens.",
      visibleWhen: { field: "mode", is: ["branch"] },
    }),
    branchDescription: F.text("Description", "Add SQL & YAML formatters", {
      placeholder: "Add SQL & YAML formatters",
      hint: "Accents are folded and the text becomes lowercase kebab-case.",
      visibleWhen: { field: "mode", is: ["branch"] },
    }),
    githubUrl: F.text("GitHub URL", "https://github.com/vercel/next.js/blob/canary/package.json", {
      mono: true,
      placeholder: "https://github.com/owner/repo/blob/main/file.ts",
      hint: "Repository, file, tree, issue, pull request, commit, release, compare, gist and SSH clone URLs.",
      visibleWhen: { field: "mode", is: ["github"] },
    }),
    templates: F.text("Templates", "Node.js, macOS, VS Code", {
      placeholder: "Node.js, Python, macOS, VS Code",
      hint: "Comma-, semicolon- or newline-separated names or aliases. Sections are written in a stable order.",
      visibleWhen: { field: "mode", is: ["gitignore"] },
    }),
    customRules: F.text("Custom rules", "*.log\n.cache/", {
      multiline: true,
      mono: true,
      placeholder: "*.log\n.cache/",
      hint: "Added last under a Custom rules comment. One pattern per line.",
      visibleWhen: { field: "mode", is: ["gitignore"] },
    }),
    version: F.text("Version", "1.4.2-beta.1+build.42", {
      mono: true,
      placeholder: "1.2.3-beta.1+build.42",
      hint: "Semantic Versioning 2.0.0. One leading v is accepted and removed.",
      visibleWhen: { field: "mode", is: ["semver"] },
    }),
    semverView: F.choice("View", "calculate", SEMVER_VIEW_OPTIONS, {
      visibleWhen: { field: "mode", is: ["semver"] },
    }),
    compareVersion: F.text("Compare with", "1.4.2", {
      mono: true,
      placeholder: "1.4.2",
      hint: "A second strict SemVer version. Build metadata is ignored by precedence.",
      visibleWhen: { field: "semverView", is: ["calculate"] },
    }),
  },
  presets: [
    {
      slug: "conventional-commit",
      name: "Conventional Commit Builder",
      description:
        "Build a Conventional Commits message with a type, scope, breaking marker, summary and body.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "conventional commit",
        "commit message",
        "feat fix",
        "breaking change",
        "git commit",
      ],
      locked: { mode: "commit" },
      copy: {
        example: "feat(auth): add OAuth PKCE token refresh",
        howTo: [
          "Choose a Conventional Commit type and optional scope",
          "Write a one-line imperative summary and optional body",
          "Copy the message, or turn on Breaking change to add !",
        ],
        faq: [
          {
            q: "How is a breaking change marked?",
            a: "Turning on Breaking change inserts ! before the colon, for example feat(auth)!: drop the legacy cookie. A BREAKING CHANGE: footer is also valid Conventional Commits syntax but is not added automatically.",
          },
          {
            q: "Which scope characters are allowed?",
            a: "Letters, digits, dots, underscores, slashes and hyphens, starting with a letter or digit. A bare * is also accepted. Spaces and parentheses are rejected so the header stays parseable.",
          },
          {
            q: "What happens to the body?",
            a: "Line endings are normalised, trailing spaces are trimmed and the body follows the header after one blank line. Paragraph breaks inside the body are kept.",
          },
        ],
      },
    },
    {
      slug: "git-branch-name",
      name: "Git Branch Name Generator",
      description:
        "Turn a ticket and task description into a clean lowercase kebab-case branch name and switch command.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "git branch name",
        "branch generator",
        "kebab case branch",
        "ticket branch",
        "git switch",
      ],
      locked: { mode: "branch" },
      copy: {
        example:
          "feature + PK-412 + Add SQL & YAML formatters → feature/PK-412-add-sql-and-yaml-formatters",
        howTo: [
          "Choose a branch type, or none for a bare name",
          "Enter the optional ticket and the task description",
          "Copy the branch or the ready-to-run git switch -c command",
        ],
        faq: [
          {
            q: "How are accents and punctuation handled?",
            a: "Diacritics are folded, ampersands become the word and, apostrophes are removed, and every other non-alphanumeric run collapses to one hyphen. The result is lowercase kebab-case.",
          },
          {
            q: "What happens to the ticket?",
            a: "It is upper-cased, a leading # is removed, and spaces or underscores become hyphens. The ticket is omitted when the field is empty.",
          },
          {
            q: "Is the result a valid Git ref?",
            a: "Yes. The generator checks Git's ref rules, including no spaces, no .., no @{, no leading or trailing slash or dot, and the 255-byte limit. Invalid results get a notice instead of a broken command.",
          },
        ],
      },
    },
    {
      slug: "github-url-parser",
      name: "GitHub URL Parser",
      description:
        "Extract the owner, repository, ref, path and useful clone, raw and archive links from a GitHub URL.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "github url parser",
        "parse github link",
        "raw github",
        "clone url",
        "repository url",
      ],
      locked: { mode: "github" },
      copy: {
        example:
          "github.com/vercel/next.js/blob/canary/package.json → vercel / next.js / canary / package.json",
        howTo: [
          "Paste a github.com, raw.githubusercontent.com or gist.github.com URL",
          "Read the owner, repository, ref, path and resource type",
          "Copy the repository, clone, raw, patch or archive link you need",
        ],
        faq: [
          {
            q: "Does the parser call GitHub?",
            a: "No. Everything comes from the URL's own structure. It cannot verify that a repository, branch or file exists.",
          },
          {
            q: "How is a branch name containing a slash handled?",
            a: "In a /blob/ or /tree/ URL the first segment after the marker is read as the ref and the rest as the path. GitHub itself resolves the longest matching ref, which needs an API call; this offline parser cannot disambiguate feature/foo from a path segment.",
          },
          {
            q: "Which URL forms are supported?",
            a: "Repository, blob/file, tree/directory, raw, issue, pull request, commit, release tag, compare, wiki, actions, gist and git@github.com SSH clone URLs. Non-GitHub hosts are rejected rather than guessed.",
          },
        ],
      },
    },
    {
      slug: "gitignore-generator",
      name: "Gitignore Generator",
      description:
        "Combine .gitignore templates for languages, frameworks, editors and operating systems with custom rules.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "gitignore generator",
        "gitignore template",
        "node gitignore",
        "ignore files",
        "gitignore",
      ],
      locked: { mode: "gitignore" },
      copy: {
        example: "Node.js + macOS + VS Code + *.log → one commented .gitignore with three sections",
        howTo: [
          "Type the templates you want, separated by commas or newlines",
          "Add any repository-specific patterns under Custom rules",
          "Copy or download the combined .gitignore",
        ],
        faq: [
          {
            q: "Which template names are accepted?",
            a: "Node.js, Next.js, React, Python, Go, Rust, Java/Gradle/Maven, .NET, Ruby/Rails, PHP, Swift/Xcode, Android, Terraform, Docker, macOS, Windows, Linux, VS Code, JetBrains and Vim/Emacs, plus common aliases such as nodejs, py, vscode and dotnet.",
          },
          {
            q: "Are template sections deduplicated?",
            a: "Yes. Each template appears once, in the library's stable order, no matter how many aliases or repetitions were typed. Custom rules are appended once at the end.",
          },
          {
            q: "Does it detect my project automatically?",
            a: "No. The page has no repository access. Choose the templates that match the repository by hand, then add project-specific paths in the custom rules box.",
          },
        ],
      },
    },
    {
      slug: "semver-calculator",
      name: "SemVer Calculator",
      description:
        "Parse a semantic version, compare precedence and list the next major, minor, patch and prerelease versions.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "semver calculator",
        "bump version",
        "compare versions",
        "version increment",
        "semantic version",
      ],
      locked: { mode: "semver", semverView: "calculate" },
      copy: {
        example: "1.4.2-beta.1+build.42 compared with 1.4.2 → lower precedence; patch next 1.4.2",
        howTo: [
          "Enter a strict Semantic Versioning 2.0.0 version",
          "Enter the version to compare against",
          "Read the precedence and copy any next major, minor, patch or prerelease version",
        ],
        faq: [
          {
            q: "Does build metadata affect comparison?",
            a: "No. Following SemVer 2.0.0, +build.1 and +build.2 have equal precedence. The parsed build metadata is still shown in the parts table.",
          },
          {
            q: "How do the prerelease bumps work?",
            a: "Premajor, preminor and prepatch start at alpha.0. Prerelease increments a trailing number (beta.1 to beta.2) or appends .0 to a non-numeric identifier. Bumping a prerelease to patch, minor or major can simply drop the prerelease, matching npm semver.",
          },
          {
            q: "Are huge version numbers supported?",
            a: "Yes. Numeric identifiers are compared with BigInt, so values beyond JavaScript's safe integer range keep their order and increment correctly.",
          },
        ],
      },
    },
    {
      slug: "semver-parser",
      name: "SemVer Parser",
      description:
        "Break a Semantic Versioning 2.0.0 string into major, minor, patch, prerelease and build metadata.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "semver parser",
        "semantic version",
        "parse version",
        "prerelease",
        "build metadata",
      ],
      locked: { mode: "semver", semverView: "parse" },
      copy: {
        example: "1.4.2-beta.1+build.42 → major 1, minor 4, patch 2, beta.1, build.42",
        howTo: [
          "Paste a Semantic Versioning 2.0.0 version",
          "Read the major, minor, patch, prerelease and build rows",
          "Copy the normalized version or the JSON parts",
        ],
        faq: [
          {
            q: "Is a leading v accepted?",
            a: "One leading v or V is accepted and removed from the normalized version, so v2.1.0 and 2.1.0 parse to the same parts. A second v or any other prefix is rejected.",
          },
          {
            q: "Which strings are invalid?",
            a: "Versions such as 1.2, 01.2.3, 1.02.3, 1.2.3-01, 1.2.3- and 1.2.3+ are rejected. Core numbers and numeric prerelease identifiers cannot have leading zeros; build identifiers may.",
          },
          {
            q: "Are prerelease identifiers compared numerically?",
            a: "This parser page only splits the parts. The SemVer Calculator page compares numeric identifiers numerically and alphanumeric identifiers lexically, as the specification requires.",
          },
        ],
      },
    },
  ],
})
