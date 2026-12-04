import { readFile, readdir, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const northstarPath = path.join(root, "docs/NORTHSTAR.md")
const dataDir = path.join(root, "scripts/catalog-data")
const catalogPath = path.join(root, "packages/tools-catalog/src/catalog.json")
const publicDir = path.join(root, "apps/web/public")

const CATEGORY_META = {
  paperwork: {
    name: "Paperwork",
    tagline: "The paper trail, minus the printer.",
    description:
      "Merge, split, sign, redact, and inspect PDFs. Every page is processed in this tab.",
    accent: "#E4572E",
    icon: "folder",
    engineId: "pdf",
    inputMode: "files",
    archetype: "file-pipeline",
    acceptMimes: ["application/pdf"],
    acceptExtensions: [".pdf"],
    sample: "pdf",
  },
  snapshots: {
    name: "Snapshots",
    tagline: "Pixels in, pixels out.",
    description:
      "Resize, convert, crop, and clean up images without sending a pixel anywhere.",
    accent: "#E9A23B",
    icon: "camera",
    engineId: "image",
    inputMode: "files",
    archetype: "file-pipeline",
    acceptMimes: ["image/*"],
    acceptExtensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    sample: "image",
  },
  motion: {
    name: "Sound & Motion",
    tagline: "Clips, tones, and time.",
    description:
      "Trim clips, pull sound, and measure waveforms with the browser's own media stack.",
    accent: "#8B7BB5",
    icon: "waveform",
    engineId: "media",
    inputMode: "files",
    archetype: "file-pipeline",
    acceptMimes: ["audio/*", "video/*"],
    acceptExtensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    sample: "video",
  },
  code: {
    name: "Code & Data",
    tagline: "Tidy the machine.",
    description:
      "Format, convert, diff, hash, and decode the small things that interrupt a build.",
    accent: "#5B8DB8",
    icon: "terminal",
    engineId: "native",
    inputMode: "text",
    archetype: "text-transform",
    acceptMimes: ["text/plain", "application/json", "text/csv"],
    acceptExtensions: [".txt", ".json", ".csv", ".sql", ".log"],
  },
  words: {
    name: "Words",
    tagline: "Make the sentence behave.",
    description: "Count, clean, sort, and reshape text without leaving the page.",
    accent: "#2A9D8F",
    icon: "text",
    engineId: "text",
    inputMode: "text",
    archetype: "text-transform",
    acceptMimes: ["text/plain", "text/markdown"],
    acceptExtensions: [".txt", ".md"],
  },
  studio: {
    name: "Studio",
    tagline: "Color, type, and the page.",
    description:
      "Pick colors, check contrast, build scales, and export CSS from a local drafting table.",
    accent: "#A495C9",
    icon: "palette",
    engineId: "native",
    inputMode: "text",
    archetype: "studio",
    acceptMimes: ["image/*"],
    acceptExtensions: [".png", ".jpg", ".jpeg", ".webp", ".svg"],
  },
  ledger: {
    name: "Ledger",
    tagline: "Money on one line.",
    description:
      "Loans, invoices, margins, and everyday money math with the numbers kept on your side.",
    accent: "#7A9E7E",
    icon: "receipt",
    engineId: "native",
    inputMode: "none",
    archetype: "calculator-generator",
    acceptMimes: [],
    acceptExtensions: [],
  },
  desk: {
    name: "Desk",
    tagline: "Files, folders, and archives.",
    description: "Bundle, inspect, rename, and compare files without an upload form.",
    accent: "#B86B4B",
    icon: "drawer",
    engineId: "archive",
    inputMode: "files",
    archetype: "file-pipeline",
    acceptMimes: ["*/*"],
    acceptExtensions: [],
    sample: "zip",
  },
  signal: {
    name: "Signal",
    tagline: "Keep the private things private.",
    description:
      "Passwords, keys, TOTP codes, and metadata checks built on Web Crypto and your own clock.",
    accent: "#B23A2E",
    icon: "lock",
    engineId: "native",
    inputMode: "text",
    archetype: "calculator-generator",
    acceptMimes: ["*/*"],
    acceptExtensions: [],
  },
  everyday: {
    name: "Everyday",
    tagline: "The small things that save a tab.",
    description: "Convert units, compare time zones, and settle tiny questions fast.",
    accent: "#C98262",
    icon: "compass",
    engineId: "native",
    inputMode: "none",
    archetype: "calculator-generator",
    acceptMimes: ["*/*"],
    acceptExtensions: [],
  },
  kitchen: {
    name: "Kitchen",
    tagline: "Cooking math for real kitchens.",
    description: "Scale recipes, match pans, and dial in dough without a spreadsheet.",
    accent: "#8DAF91",
    icon: "pot",
    engineId: "native",
    inputMode: "none",
    archetype: "calculator-generator",
    acceptMimes: [],
    acceptExtensions: [],
  },
  body: {
    name: "Body",
    tagline: "Numbers for the meat suit.",
    description: "Body, pace, sleep, and training estimates that stay on the device.",
    accent: "#C98262",
    icon: "pulse",
    engineId: "native",
    inputMode: "none",
    archetype: "calculator-generator",
    acceptMimes: [],
    acceptExtensions: [],
  },
}

const DRAWER_IDS = Object.keys(CATEGORY_META)

const parseNorthstar = (markdown) => {
  const section = markdown.split("## 6. The catalog")[1]?.split("## 7. Content contract")[0]
  if (section === undefined) throw new Error("Could not find the catalog section in NORTHSTAR.md")
  const chunks = section.split(/^### /m).slice(1)
  const drawers = []
  for (const chunk of chunks) {
    const name = chunk.split("\n")[0]?.trim() ?? ""
    const toolPattern =
      /^- \*\*(.+?)\*\* \(`(.+?)`\) — (.+)\n {2}- \*\*Example:\*\* `(.+?)`\n {2}- \*\*FAQ:\*\* _(.+?)_ (.+)\n/gm
    const tools = []
    let match
    while ((match = toolPattern.exec(chunk)) !== null) {
      tools.push({
        name: match[1],
        slug: match[2],
        description: match[3],
        example: match[4],
        faq: { question: match[5], answer: match[6] },
      })
    }
    drawers.push({ name, tools })
  }
  return drawers
}

const defaultConfigFor = (drawerId, slug, index) => {
  const meta = CATEGORY_META[drawerId]
  const audioTool =
    slug.includes("audio") ||
    slug.includes("sound") ||
    slug.includes("voice") ||
    slug.includes("waveform") ||
    slug.includes("normalize")
  return {
    engineId: meta.engineId,
    archetype: meta.archetype,
    inputMode: meta.inputMode,
    acceptMimes: meta.acceptMimes,
    acceptExtensions: meta.acceptExtensions,
    fields: [],
    exampleInput: {},
    ...(meta.sample === undefined ? {} : { sample: audioTool ? "audio" : meta.sample }),
    capabilities: ["local-only"],
    featured: index < 2,
  }
}

const configFiles = await readdir(dataDir).catch(() => [])
const configs = {}
for (const file of configFiles
  .filter((name) => name.endsWith(".mjs") && !name.startsWith("_"))
  .toSorted()) {
  const module = await import(path.join(dataDir, file))
  const entries = module.default ?? module.tools ?? module.data ?? {}
  Object.assign(configs, entries)
}

const parsed = parseNorthstar(await readFile(northstarPath, "utf8"))
if (parsed.length !== 12) throw new Error(`Expected 12 drawers, parsed ${parsed.length}`)

const categories = []
const tools = []
let toolIndex = 0

for (const [drawerIndex, drawer] of parsed.entries()) {
  const drawerId = DRAWER_IDS[drawerIndex]
  const meta = CATEGORY_META[drawerId]
  if (drawer.name !== meta.name) {
    throw new Error(`Drawer ${drawerIndex} is "${drawer.name}", expected "${meta.name}"`)
  }
  categories.push({
    id: drawerId,
    name: meta.name,
    tagline: meta.tagline,
    description: meta.description,
    accent: meta.accent,
    icon: meta.icon,
  })

  if (drawer.tools.length !== 12) {
    throw new Error(`${drawer.name} has ${drawer.tools.length} tools, expected 12`)
  }

  for (const [index, entry] of drawer.tools.entries()) {
    toolIndex += 1
    const config = { ...defaultConfigFor(drawerId, entry.slug, index), ...configs[entry.slug] }
    const fields = config.fields ?? []
    const exampleInput = {
      ...Object.fromEntries(
        fields
          .filter((field) => field.defaultValue !== undefined)
          .map((field) => [field.id, field.defaultValue]),
      ),
      ...config.exampleInput,
    }
    const searchWords = [...new Set([
      ...entry.name.toLowerCase().split(/[^a-z0-9]+/),
      ...entry.slug.split("-"),
      ...(config.keywords ?? []),
      drawerId,
    ].filter((word) => word.length > 1))]

    const relatedSlugs =
      config.relatedSlugs ??
      drawer.tools
        .filter((tool) => tool.slug !== entry.slug)
        .slice(index, index + 3)
        .map((tool) => tool.slug)

    const seoTitleBase = `${entry.name} — ${meta.name}`
    const seoTitle =
      config.seoTitle ?? (seoTitleBase.length <= 56 ? `${seoTitleBase} | Liteutils` : seoTitleBase)
    const seoDescription = (
      config.seoDescription ??
      `${entry.description} Runs locally in your browser; nothing is uploaded.`
    ).slice(0, 158)

    tools.push({
      slug: entry.slug,
      name: entry.name,
      description: entry.description,
      example: entry.example,
      faq: entry.faq,
      exampleInput,
      primaryCategory: drawerId,
      categories: config.categories ?? [drawerId],
      keywords: [...new Set(searchWords)].slice(0, 12),
      acceptMimes: config.acceptMimes ?? [],
      acceptExtensions: config.acceptExtensions ?? [],
      ...(config.sample === undefined ? {} : { sample: config.sample }),
      engineId: config.engineId,
      archetype: config.archetype,
      inputMode: config.inputMode,
      fields,
      capabilities: config.capabilities ?? ["local-only"],
      seoTitle,
      seoDescription,
      relatedSlugs,
      featured: config.featured ?? index < 2,
    })
  }
}

if (tools.length !== 144) throw new Error(`Expected 144 tools, built ${tools.length}`)

const catalog = { categories, tools }
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`)

const legacyCategoryRedirects = {
  pdf: "paperwork",
  image: "snapshots",
  video: "motion",
  audio: "motion",
  developer: "code",
  data: "code",
  text: "words",
  design: "studio",
  business: "ledger",
  student: "words",
  crypto: "signal",
  utilities: "everyday",
  files: "desk",
  social: "snapshots",
  kitchen: "kitchen",
  health: "body",
}

const legacyToolRedirects = {
  "audio-convert": "audio-converter",
  "color-contrast": "contrast-checker",
  "qr-code": "qr-generator",
}

const redirectLines = [
  ...Object.entries(legacyCategoryRedirects).map(
    ([from, to]) => `/category/${from} /category/${to} 301`,
  ),
  ...Object.entries(legacyToolRedirects).map(([from, to]) => `/tools/${from} /tools/${to} 301`),
  "/tools/qr-code /tools/qr-generator 301",
]

await readFile(path.join(publicDir, "_redirects"), "utf8").catch(() => "")
await writeFile(path.join(publicDir, "_redirects"), `${redirectLines.join("\n")}\n`)

console.log(
  `[liteutils] wrote catalog.json: ${tools.length} tools across ${categories.length} drawers`,
)
