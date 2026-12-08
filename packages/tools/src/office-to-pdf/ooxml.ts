import { fileInputError } from "../_shared/input.ts"
import { readZipEntries } from "../_shared/zip.ts"

/**
 * Minimal OOXML readers for the two file-producing Office pages.
 *
 * The job extracts the text model only: document order, paragraph text,
 * heading levels and list bullets. It does not render Office layout, images,
 * tables, charts or headers. The page copy says so plainly. The parser is
 * worker-safe: no DOMParser, no document and no external XML package.
 */

export type OfficeKind = "docx" | "pptx"

export interface OfficeBlock {
  readonly kind: "heading" | "paragraph" | "list" | "page-break"
  readonly level: number
  readonly text: string
}

export interface OfficeDocument {
  readonly kind: OfficeKind
  readonly blocks: ReadonlyArray<OfficeBlock>
  readonly slides: number
  readonly words: number
}

const XML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
}

const decodeXml = (value: string): string =>
  value.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/giu, (match: string, body: string): string => {
    if (body.startsWith("#")) {
      const hex = body[1] === "x" || body[1] === "X"
      const digits = hex ? body.slice(2) : body.slice(1)
      const code = Number.parseInt(digits, hex ? 16 : 10)
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    }
    return XML_ENTITIES[body] ?? XML_ENTITIES[body.toLowerCase()] ?? match
  })

const stripTags = (value: string): string => decodeXml(value.replace(/<[^>]*>/gu, ""))

const textOfAttribute = (tag: string, name: string): string | undefined => {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "iu")
  const match = pattern.exec(tag)
  return match?.[1] ?? match?.[2]
}

const paragraphText = (block: string, tokenPattern: RegExp): string => {
  let text = ""
  let match: RegExpExecArray | null = tokenPattern.exec(block)
  while (match !== null) {
    if (match[1] !== undefined) {
      text += decodeXml(match[1])
    } else if ((match[0] ?? "").includes("w:tab")) {
      text += "\t"
    } else {
      text += "\n"
    }
    match = tokenPattern.exec(block)
  }
  return text
}

const countWords = (value: string): number =>
  (value.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length

const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

const docxHeadingLevel = (block: string): number => {
  const styleTag = /<w:pStyle\b[^>]*>/iu.exec(block)?.[0]
  const style = styleTag === undefined ? "" : (textOfAttribute(styleTag, "w:val") ?? "")
  const heading = /^heading\s*(\d)$/iu.exec(style)
  if (heading?.[1] !== undefined) return Math.min(6, Math.max(1, Number(heading[1])))
  if (/^title$/iu.test(style)) return 1
  const outlineTag = /<w:outlineLvl\b[^>]*>/iu.exec(block)?.[0]
  const outline = outlineTag === undefined ? undefined : textOfAttribute(outlineTag, "w:val")
  if (outline !== undefined && /^\d+$/u.test(outline)) {
    return Math.min(6, Number(outline) + 1)
  }
  return 0
}

const docxListLevel = (block: string): number | undefined => {
  if (!/<w:numPr\b/iu.test(block)) return undefined
  const levelTag = /<w:ilvl\b[^>]*>/iu.exec(block)?.[0]
  const level = levelTag === undefined ? undefined : textOfAttribute(levelTag, "w:val")
  return level !== undefined && /^\d+$/u.test(level) ? Number(level) : 0
}

export const parseDocx = (xml: string, fileName: string): OfficeDocument => {
  const blocks: Array<OfficeBlock> = []
  let words = 0
  const paragraph = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/giu
  let match: RegExpExecArray | null = paragraph.exec(xml)
  while (match !== null) {
    const inner = match[1] ?? ""
    const text = paragraphText(
      inner,
      /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab(?:\s[^>]*)?\/>|<w:br(?:\s[^>]*)?\/>/giu,
    )
      .replaceAll(String.fromCharCode(0), "")
      .trimEnd()
    const heading = docxHeadingLevel(inner)
    const list = docxListLevel(inner)
    const pageBreak = /<w:br\b[^>]*w:type="page"[^>]*\/>/iu.exec(inner)
    const firstText = /<w:t\b/iu.exec(inner)
    const breakFirst =
      pageBreak !== null && (firstText === null || (pageBreak.index ?? 0) < (firstText.index ?? 0))
    if (breakFirst) blocks.push({ kind: "page-break", level: 0, text: "" })
    if (text.trim().length > 0) {
      const cleaned = text.replace(/\t/gu, "    ")
      words += countWords(cleaned)
      if (heading > 0) {
        blocks.push({ kind: "heading", level: heading, text: cleaned.trim() })
      } else if (list !== undefined) {
        blocks.push({ kind: "list", level: list, text: cleaned.trim() })
      } else {
        blocks.push({ kind: "paragraph", level: 0, text: cleaned.trim() })
      }
    }
    if (pageBreak !== null && !breakFirst) {
      blocks.push({ kind: "page-break", level: 0, text: "" })
    }
    match = paragraph.exec(xml)
  }
  if (blocks.length === 0) {
    fileInputError(
      `${fileName} contains no readable paragraph text. Headers, footers and embedded images are not part of the text layout.`,
    )
  }
  return { kind: "docx", blocks, slides: 0, words }
}

export const parsePptx = (
  parts: Readonly<Record<string, Uint8Array>>,
  fileName: string,
): OfficeDocument => {
  const slides = Object.keys(parts)
    .map((name) => {
      const match = /^ppt\/slides\/slide(\d+)\.xml$/u.exec(name)
      return match?.[1] === undefined ? undefined : { name, number: Number(match[1]) }
    })
    .filter(
      (slide): slide is { readonly name: string; readonly number: number } => slide !== undefined,
    )
    .sort((left, right) => left.number - right.number)
  if (slides.length === 0) {
    fileInputError(
      `${fileName} has no slide parts. Save it as a PowerPoint presentation and try again.`,
    )
  }
  const blocks: Array<OfficeBlock> = []
  let words = 0
  for (const [index, slide] of slides.entries()) {
    const xml = new TextDecoder("utf-8", { fatal: false }).decode(parts[slide.name])
    const paragraphs: Array<string> = []
    const paragraph = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/giu
    let match: RegExpExecArray | null = paragraph.exec(xml)
    while (match !== null) {
      const text = paragraphText(
        match[1] ?? "",
        /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br(?:\s[^>]*)?\/>/giu,
      )
        .replaceAll(String.fromCharCode(0), "")
        .trim()
      if (text.length > 0) paragraphs.push(text)
      match = paragraph.exec(xml)
    }
    if (index > 0) blocks.push({ kind: "page-break", level: 0, text: "" })
    const title = paragraphs[0] ?? `Slide ${slide.number}`
    blocks.push({ kind: "heading", level: 1, text: title })
    for (const text of paragraphs.slice(1)) {
      blocks.push({ kind: "paragraph", level: 0, text })
    }
    for (const text of paragraphs) words += countWords(text)
  }
  return { kind: "pptx", blocks, slides: slides.length, words }
}

export const officeKindOf = (file: File): OfficeKind | undefined => {
  const name = file.name.toLowerCase()
  if (name.endsWith(".docx")) return "docx"
  if (name.endsWith(".pptx")) return "pptx"
  if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "docx"
  }
  if (file.type === "application/vnd.openxmlformats-officedocument.presentationml.presentation") {
    return "pptx"
  }
  return undefined
}

export const readOfficeDocument = async (file: File): Promise<OfficeDocument> => {
  const kind = officeKindOf(file)
  if (kind === undefined) {
    fileInputError(
      `${file.name} is not a Word (.docx) or PowerPoint (.pptx) file. Choose a modern Office document, not the older .doc or .ppt format.`,
    )
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength === 0) fileInputError(`${file.name} is empty.`)
  const entries = await readZipEntries(bytes, {
    include: (entry) =>
      entry.name === "word/document.xml" ||
      entry.name.startsWith("ppt/slides/slide") ||
      entry.name === "[Content_Types].xml",
  })
  if (kind === "docx") {
    const document = entries["word/document.xml"]
    if (document === undefined) {
      fileInputError(
        `${file.name} has no word/document.xml part. It may not be a Word document, or it may be damaged.`,
      )
    }
    return parseDocx(new TextDecoder("utf-8", { fatal: false }).decode(document), file.name)
  }
  return parsePptx(entries, file.name)
}

export const officeTitle = (file: File): string => baseName(file.name)
