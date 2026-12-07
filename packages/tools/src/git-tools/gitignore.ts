/**
 * Small, local .gitignore template library.
 *
 * Selections are matched case-insensitively against canonical labels and
 * common aliases. Sections are emitted in the library's stable order, never in
 * the order the visitor happened to type them, so the same selections always
 * produce the same file. Custom rules always come last.
 */

export interface GitignoreTemplate {
  readonly id: string
  readonly label: string
  readonly aliases: ReadonlyArray<string>
  readonly rules: ReadonlyArray<string>
}

export interface GitignoreInput {
  readonly templates: string
  readonly customRules: string
}

export interface GitignoreResult {
  readonly content: string
  readonly selected: ReadonlyArray<GitignoreTemplate>
  readonly ruleCount: number
  readonly byteCount: number
}

export const GITIGNORE_TEMPLATES: ReadonlyArray<GitignoreTemplate> = [
  {
    id: "node",
    label: "Node.js",
    aliases: ["node", "nodejs", "npm"],
    rules: [
      "node_modules/",
      "npm-debug.log*",
      "yarn-debug.log*",
      "yarn-error.log*",
      "pnpm-debug.log*",
      ".pnpm-store/",
      ".env",
      ".env.local",
      "dist/",
      "build/",
      "coverage/",
    ],
  },
  {
    id: "next",
    label: "Next.js",
    aliases: ["next", "nextjs", "next.js"],
    rules: [".next/", "out/", "next-env.d.ts", ".vercel"],
  },
  {
    id: "react",
    label: "React (Vite / CRA)",
    aliases: ["react", "reactjs", "vite", "cra"],
    rules: ["build/", "dist/", ".vite/"],
  },
  {
    id: "python",
    label: "Python",
    aliases: ["python", "py", "pip", "venv"],
    rules: [
      "__pycache__/",
      "*.py[cod]",
      ".venv/",
      "venv/",
      ".env",
      ".pytest_cache/",
      ".mypy_cache/",
      ".ruff_cache/",
      "*.egg-info/",
    ],
  },
  {
    id: "go",
    label: "Go",
    aliases: ["go", "golang"],
    rules: ["bin/", "*.exe", "*.test", "*.out", "vendor/"],
  },
  {
    id: "rust",
    label: "Rust",
    aliases: ["rust", "cargo"],
    rules: ["target/", "**/*.rs.bk"],
  },
  {
    id: "java",
    label: "Java / Gradle / Maven",
    aliases: ["java", "gradle", "maven", "jvm"],
    rules: [
      ".gradle/",
      "build/",
      "target/",
      "*.class",
      "*.jar",
      "!gradle/wrapper/gradle-wrapper.jar",
    ],
  },
  {
    id: "dotnet",
    label: ".NET",
    aliases: ["dotnet", ".net", "net", "csharp", "c#"],
    rules: ["bin/", "obj/", "*.user", "*.suo", ".vs/"],
  },
  {
    id: "ruby",
    label: "Ruby / Rails",
    aliases: ["ruby", "rails", "bundler"],
    rules: [".bundle/", "log/", "tmp/", "storage/", "vendor/bundle/", ".env"],
  },
  {
    id: "php",
    label: "PHP / Composer",
    aliases: ["php", "composer", "laravel"],
    rules: ["/vendor/", ".phpunit.result.cache", ".env"],
  },
  {
    id: "swift",
    label: "Swift / Xcode",
    aliases: ["swift", "xcode", "ios"],
    rules: [".build/", "DerivedData/", "*.xcuserstate", "xcuserdata/"],
  },
  {
    id: "android",
    label: "Android",
    aliases: ["android"],
    rules: [".gradle/", "local.properties", "*.iml", ".cxx/", "build/", "captures/"],
  },
  {
    id: "terraform",
    label: "Terraform",
    aliases: ["terraform", "tf", "opentofu"],
    rules: [
      ".terraform/",
      "*.tfstate",
      "*.tfstate.*",
      "crash.log",
      "*.tfvars",
      "override.tf",
      "override.tf.json",
    ],
  },
  {
    id: "docker",
    label: "Docker",
    aliases: ["docker", "containers"],
    rules: [".docker/", "docker-compose.override.yml"],
  },
  {
    id: "macos",
    label: "macOS",
    aliases: ["macos", "mac", "osx", "darwin"],
    rules: [".DS_Store", ".AppleDouble", ".LSOverride", "._*"],
  },
  {
    id: "windows",
    label: "Windows",
    aliases: ["windows", "win"],
    rules: ["Thumbs.db", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/"],
  },
  {
    id: "linux",
    label: "Linux",
    aliases: ["linux", "unix"],
    rules: ["*~", ".directory"],
  },
  {
    id: "vscode",
    label: "VS Code",
    aliases: ["vscode", "vs code", "visual studio code"],
    rules: [".vscode/*", "!.vscode/extensions.json", "!.vscode/settings.json"],
  },
  {
    id: "jetbrains",
    label: "JetBrains IDEs",
    aliases: ["jetbrains", "intellij", "idea", "webstorm", "pycharm"],
    rules: [".idea/", "*.iml", "*.iws"],
  },
  {
    id: "vim",
    label: "Vim / Emacs",
    aliases: ["vim", "emacs", "editor"],
    rules: ["*.swp", "*.swo", "*~", "\\#*\\#", ".\\#*"],
  },
]

const aliasKey = (value: string): string =>
  value
    .toLocaleLowerCase()
    .replace(/&/gu, "and")
    .replace(/[^a-z0-9]+/gu, "")

const TEMPLATE_BY_ALIAS: ReadonlyMap<string, GitignoreTemplate> = (() => {
  const map = new Map<string, GitignoreTemplate>()
  for (const template of GITIGNORE_TEMPLATES) {
    map.set(aliasKey(template.id), template)
    map.set(aliasKey(template.label), template)
    for (const alias of template.aliases) map.set(aliasKey(alias), template)
  }
  return map
})()

const normalizeCustomRules = (raw: string): string => {
  const lines = raw
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
  while (lines.length > 0 && lines[0]?.trim().length === 0) lines.shift()
  while (lines.length > 0 && lines.at(-1)?.trim().length === 0) lines.pop()
  return lines.join("\n")
}

export const buildGitignore = (input: GitignoreInput): GitignoreResult => {
  const selected = new Set<GitignoreTemplate>()
  for (const token of input.templates.split(/[,;\n]+/u)) {
    const choice = token.trim()
    if (choice.length === 0) continue
    const template = TEMPLATE_BY_ALIAS.get(aliasKey(choice))
    if (template === undefined) {
      throw new Error(
        `Unknown .gitignore template "${choice}". Choose from ${GITIGNORE_TEMPLATES.map((entry) => entry.label).join(", ")}.`,
      )
    }
    selected.add(template)
  }
  const custom = normalizeCustomRules(input.customRules)
  if (selected.size === 0 && custom.length === 0) {
    throw new Error("Choose at least one template or add a custom rule.")
  }

  const sections: Array<string> = []
  for (const template of GITIGNORE_TEMPLATES) {
    if (!selected.has(template)) continue
    sections.push(`# ${template.label}\n${template.rules.join("\n")}`)
  }
  if (custom.length > 0) sections.push(`# Custom rules\n${custom}`)
  const content = `${sections.join("\n\n")}\n`
  const ruleCount = content
    .split("\n")
    .filter((line) => line.trim().length > 0 && !line.trimStart().startsWith("#")).length
  return {
    content,
    selected: GITIGNORE_TEMPLATES.filter((template) => selected.has(template)),
    ruleCount,
    byteCount: new TextEncoder().encode(content).length,
  }
}
