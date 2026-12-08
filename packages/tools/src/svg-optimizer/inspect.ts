import { fmt } from "@liteutils/toolkit"

export interface SvgTagCount {
  readonly tag: string
  readonly count: number
}

export interface SvgInspection {
  readonly bytes: number
  readonly width: string
  readonly height: string
  readonly viewBox: string
  readonly elements: number
  readonly tags: ReadonlyArray<SvgTagCount>
  readonly paths: number
  readonly groups: number
  readonly text: number
  readonly images: number
  readonly hasScript: boolean
  readonly hasForeignObject: boolean
  readonly eventAttributes: number
  readonly title: string
}

const attributeOf = (attributes: string, name: string): string | undefined => {
  const match = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "iu").exec(attributes)
  return match?.[1]?.trim()
}

const decode = (value: string): string =>
  value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")

export const inspectSvg = (source: string): SvgInspection => {
  const root = /<svg\b([^>]*)>/iu.exec(source)
  const attributes = root?.[1] ?? ""
  const counts = new Map<string, number>()
  for (const match of source.matchAll(/<([a-zA-Z][\w:-]*)\b/gu)) {
    const tag = match[1]
    if (tag === undefined) continue
    const lower = tag.toLowerCase()
    counts.set(lower, (counts.get(lower) ?? 0) + 1)
  }
  counts.delete("svg")
  const tags = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .toSorted((left, right) => right.count - left.count || left.tag.localeCompare(right.tag))
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/iu.exec(source)
  const title = decode((titleMatch?.[1] ?? "").trim())
  return {
    bytes: new TextEncoder().encode(source).byteLength,
    width: attributeOf(attributes, "width") ?? "auto",
    height: attributeOf(attributes, "height") ?? "auto",
    viewBox: attributeOf(attributes, "viewBox") ?? "none",
    elements: tags.reduce((sum, entry) => sum + entry.count, 0),
    tags,
    paths: counts.get("path") ?? 0,
    groups: counts.get("g") ?? 0,
    text: counts.get("text") ?? 0,
    images: counts.get("image") ?? 0,
    hasScript: /<script\b/iu.test(source),
    hasForeignObject: /<foreignObject\b/iu.test(source),
    eventAttributes: (source.match(/\son[a-z]+\s*=/giu) ?? []).length,
    title,
  }
}

export const inspectionReport = (source: string, inspection: SvgInspection): string =>
  [
    `SVG · ${fmt.bytes(inspection.bytes)}`,
    `Size: ${inspection.width} × ${inspection.height} · viewBox ${inspection.viewBox}`,
    `Elements: ${inspection.elements} · paths ${inspection.paths} · groups ${inspection.groups} · text ${inspection.text} · images ${inspection.images}`,
    `Top tags: ${inspection.tags
      .slice(0, 6)
      .map((entry) => `${entry.tag} ${entry.count}`)
      .join(" · ")}`,
    ...(inspection.title.length > 0 ? [`Title: ${inspection.title}`] : []),
    ...(inspection.hasScript || inspection.hasForeignObject || inspection.eventAttributes > 0
      ? [
          `Active content: ${[
            inspection.hasScript ? "script" : "",
            inspection.hasForeignObject ? "foreignObject" : "",
            inspection.eventAttributes > 0
              ? `${inspection.eventAttributes} event attribute(s)`
              : "",
          ]
            .filter((part) => part.length > 0)
            .join(" · ")}`,
        ]
      : []),
    "Read locally in this tab; nothing was uploaded.",
    source,
  ].join("\n")
