/**
 * A small, dependency-free XML well-formedness checker and formatter.
 *
 * It is not a schema validator and it does not resolve DTD entities. It checks
 * tag nesting, attribute syntax, duplicate attributes, comments, CDATA,
 * declarations and the single-root rule, then pretty-prints the same tokens.
 * Text nodes are preserved in mixed content so formatting does not join or
 * split words that were meant to be inline.
 */

export interface XmlIssue {
  readonly message: string
  readonly line: number
  readonly column: number
}

export interface XmlAttribute {
  readonly name: string
  readonly value: string
}

export interface XmlElement {
  readonly type: "element"
  readonly name: string
  readonly openTag: string
  readonly closeTag: string
  readonly attributes: ReadonlyArray<XmlAttribute>
  readonly selfClosing: boolean
  readonly children: ReadonlyArray<XmlNode>
  readonly line: number
  readonly column: number
}

export type XmlNode =
  | XmlElement
  | { readonly type: "text"; readonly raw: string; readonly line: number; readonly column: number }
  | {
      readonly type: "comment"
      readonly raw: string
      readonly line: number
      readonly column: number
    }
  | { readonly type: "cdata"; readonly raw: string; readonly line: number; readonly column: number }
  | { readonly type: "pi"; readonly raw: string; readonly line: number; readonly column: number }

export interface XmlDocument {
  readonly prolog: ReadonlyArray<XmlNode>
  readonly root: XmlElement
  readonly epilog: ReadonlyArray<XmlNode>
  readonly stats: XmlStats
}

export interface XmlStats {
  readonly elements: number
  readonly attributes: number
  readonly maxDepth: number
  readonly comments: number
  readonly cdata: number
  readonly textCharacters: number
}

export interface XmlParseResult {
  readonly ok: boolean
  readonly document?: XmlDocument
  readonly issues: ReadonlyArray<XmlIssue>
  readonly stats: XmlStats
}

const NAME = /^[\p{L}_:][\p{L}\p{N}._:-]*$/u
const ENTITY = /^&(?:[\p{L}_:][\p{L}\p{N}._:-]*|#\d+|#x[0-9a-fA-F]+);/u

const emptyStats: XmlStats = {
  elements: 0,
  attributes: 0,
  maxDepth: 0,
  comments: 0,
  cdata: 0,
  textCharacters: 0,
}

const lineStarts = (input: string): ReadonlyArray<number> => {
  const starts = [0]
  for (let index = 0; index < input.length; index += 1) {
    if (input[index] === "\n") starts.push(index + 1)
  }
  return starts
}

const positionOf = (
  starts: ReadonlyArray<number>,
  index: number,
): { readonly line: number; readonly column: number } => {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if ((starts[middle] ?? 0) <= index) low = middle
    else high = middle - 1
  }
  return { line: low + 1, column: index - (starts[low] ?? 0) + 1 }
}

const checkAmpersands = (
  value: string,
  baseLine: number,
  baseColumn: number,
  issues: Array<XmlIssue>,
): void => {
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== "&") continue
    if (!ENTITY.test(value.slice(index))) {
      issues.push({
        message: "A bare & must start an entity such as &amp;.",
        line: baseLine,
        column: baseColumn + index,
      })
    }
  }
}

interface OpenTag {
  readonly name: string
  readonly raw: string
  readonly selfClosing: boolean
  readonly attributes: ReadonlyArray<XmlAttribute>
}

const parseOpenTag = (
  raw: string,
  line: number,
  column: number,
  issues: Array<XmlIssue>,
): OpenTag | undefined => {
  const inner = raw.slice(1, -1).trimEnd()
  const selfClosing = inner.endsWith("/")
  const body = (selfClosing ? inner.slice(0, -1) : inner).trimEnd()
  const nameMatch = /^([^\s/>]+)/u.exec(body)
  const name = nameMatch?.[1]
  if (name === undefined || !NAME.test(name)) {
    issues.push({ message: "The tag name is not a valid XML name.", line, column })
    return undefined
  }
  const attributes: Array<XmlAttribute> = []
  let index = name.length
  const seen = new Set<string>()
  while (index < body.length) {
    while (index < body.length && /\s/u.test(body[index] ?? "")) index += 1
    if (index >= body.length) break
    const start = index
    while (index < body.length && !/[\s=]/u.test(body[index] ?? "")) index += 1
    const attributeName = body.slice(start, index)
    if (!NAME.test(attributeName)) {
      issues.push({
        message: `"${attributeName}" is not a valid attribute name.`,
        line,
        column,
      })
      return undefined
    }
    if (seen.has(attributeName)) {
      issues.push({ message: `The attribute "${attributeName}" appears twice.`, line, column })
    }
    seen.add(attributeName)
    while (index < body.length && /\s/u.test(body[index] ?? "")) index += 1
    if (body[index] !== "=") {
      issues.push({
        message: `The attribute "${attributeName}" has no value.`,
        line,
        column,
      })
      return undefined
    }
    index += 1
    while (index < body.length && /\s/u.test(body[index] ?? "")) index += 1
    const quote = body[index]
    if (quote !== '"' && quote !== "'") {
      issues.push({
        message: `The value of "${attributeName}" must be quoted.`,
        line,
        column,
      })
      return undefined
    }
    index += 1
    const valueStart = index
    while (index < body.length && body[index] !== quote) {
      if (body[index] === "<") {
        issues.push({
          message: `The value of "${attributeName}" contains a raw <.`,
          line,
          column,
        })
        return undefined
      }
      index += 1
    }
    if (index >= body.length) {
      issues.push({ message: `The value of "${attributeName}" is not closed.`, line, column })
      return undefined
    }
    const value = body.slice(valueStart, index)
    checkAmpersands(value, line, column, issues)
    attributes.push({ name: attributeName, value })
    index += 1
  }
  return { name, raw, selfClosing, attributes }
}

const makeStats = (
  root: XmlElement,
  prolog: ReadonlyArray<XmlNode>,
  epilog: ReadonlyArray<XmlNode>,
): XmlStats => {
  let elements = 0
  let attributes = 0
  let maxDepth = 0
  let comments = 0
  let cdata = 0
  let textCharacters = 0
  const visit = (node: XmlNode, depth: number): void => {
    if (node.type === "element") {
      elements += 1
      attributes += node.attributes.length
      maxDepth = Math.max(maxDepth, depth)
      for (const child of node.children) visit(child, depth + 1)
    } else if (node.type === "comment") {
      comments += 1
    } else if (node.type === "cdata") {
      cdata += 1
      textCharacters += node.raw.length
    } else if (node.type === "text") {
      textCharacters += node.raw.length
    }
  }
  visit(root, 1)
  for (const node of [...prolog, ...epilog]) {
    if (node.type === "comment") comments += 1
  }
  return { elements, attributes, maxDepth, comments, cdata, textCharacters }
}

export const parseXml = (input: string): XmlParseResult => {
  const issues: Array<XmlIssue> = []
  const starts = lineStarts(input)
  const at = (index: number) => positionOf(starts, index)
  const prolog: Array<XmlNode> = []
  const epilog: Array<XmlNode> = []
  let root: XmlElement | undefined
  const stack: Array<XmlElement> = []
  let seenRoot = false
  let seenDeclaration = false
  let seenDoctype = false
  let index = 0

  const addNode = (node: XmlNode): void => {
    const parent = stack[stack.length - 1]
    if (parent !== undefined) {
      ;(parent.children as Array<XmlNode>).push(node)
      return
    }
    if (root === undefined) prolog.push(node)
    else epilog.push(node)
  }

  while (index < input.length) {
    if (input[index] !== "<") {
      const next = input.indexOf("<", index)
      const end = next === -1 ? input.length : next
      const raw = input.slice(index, end)
      const position = at(index)
      if (raw.includes("]]>")) {
        issues.push({
          message: "]]> is not allowed in character data; wrap it in CDATA.",
          ...position,
        })
      }
      checkAmpersands(raw, position.line, position.column, issues)
      const parent = stack[stack.length - 1]
      if (parent !== undefined) {
        ;(parent.children as Array<XmlNode>).push({ type: "text", raw, ...position })
      } else if (root === undefined) {
        if (raw.trim().length > 0) {
          issues.push({ message: "Text is not allowed before the root element.", ...position })
        }
      } else if (raw.trim().length > 0) {
        issues.push({ message: "Text is not allowed after the root element.", ...position })
      } else {
        epilog.push({ type: "text", raw, ...position })
      }
      index = end
      continue
    }
    const start = index
    const position = at(start)
    if (input.startsWith("<!--", start)) {
      const end = input.indexOf("-->", start + 4)
      if (end === -1) {
        issues.push({ message: "This comment has no closing -->.", ...position })
        break
      }
      const raw = input.slice(start, end + 3)
      const inner = raw.slice(4, -3)
      if (inner.includes("--")) {
        issues.push({ message: "A comment cannot contain --.", ...position })
      }
      addNode({ type: "comment", raw, ...position })
      index = end + 3
      continue
    }
    if (input.startsWith("<![CDATA[", start)) {
      const end = input.indexOf("]]>", start + 9)
      if (end === -1) {
        issues.push({ message: "This CDATA section has no closing ]]>.", ...position })
        break
      }
      if (stack.length === 0) {
        issues.push({ message: "CDATA is only allowed inside the root element.", ...position })
      }
      const raw = input.slice(start, end + 3)
      addNode({ type: "cdata", raw, ...position })
      index = end + 3
      continue
    }
    if (input.startsWith("<!DOCTYPE", start)) {
      let cursor = start + 9
      let bracket = 0
      let quote: string | undefined
      while (cursor < input.length) {
        const character = input[cursor]
        if (quote !== undefined) {
          if (character === quote) quote = undefined
        } else if (character === '"' || character === "'") {
          quote = character
        } else if (character === "[") {
          bracket += 1
        } else if (character === "]") {
          bracket = Math.max(0, bracket - 1)
        } else if (character === ">" && bracket === 0) {
          break
        }
        cursor += 1
      }
      if (cursor >= input.length) {
        issues.push({ message: "The DOCTYPE has no closing >.", ...position })
        break
      }
      if (seenRoot) {
        issues.push({ message: "The DOCTYPE must come before the root element.", ...position })
      }
      if (seenDoctype) {
        issues.push({ message: "Only one DOCTYPE is allowed.", ...position })
      }
      seenDoctype = true
      prolog.push({ type: "pi", raw: input.slice(start, cursor + 1), ...position })
      index = cursor + 1
      continue
    }
    if (input.startsWith("<?", start)) {
      const end = input.indexOf("?>", start + 2)
      if (end === -1) {
        issues.push({ message: "This processing instruction has no closing ?>.", ...position })
        break
      }
      const raw = input.slice(start, end + 2)
      if (/^<\?xml\b/u.test(raw)) {
        if (seenDeclaration || seenRoot) {
          issues.push({ message: "The XML declaration must be the first construct.", ...position })
        }
        seenDeclaration = true
      }
      addNode({ type: "pi", raw, ...position })
      index = end + 2
      continue
    }
    if (input.startsWith("</", start)) {
      const end = input.indexOf(">", start + 2)
      if (end === -1) {
        issues.push({ message: "This closing tag has no >.", ...position })
        break
      }
      const raw = input.slice(start, end + 1)
      const name = raw.slice(2, -1).trim()
      if (!NAME.test(name)) {
        issues.push({ message: `"${name}" is not a valid closing tag name.`, ...position })
      }
      const open = stack[stack.length - 1]
      if (open === undefined) {
        issues.push({ message: `The closing tag </${name}> has no open element.`, ...position })
      } else if (open.name !== name) {
        issues.push({
          message: `Expected </${open.name}> to close the element opened on line ${open.line}, found </${name}>.`,
          ...position,
        })
        stack.pop()
      } else {
        stack.pop()
      }
      index = end + 1
      continue
    }
    if (input.startsWith("<!", start)) {
      issues.push({ message: "This markup declaration is not supported.", ...position })
      index = start + 2
      continue
    }
    let cursor = start + 1
    let quote: string | undefined
    while (cursor < input.length) {
      const character = input[cursor]
      if (quote !== undefined) {
        if (character === quote) quote = undefined
      } else if (character === '"' || character === "'") {
        quote = character
      } else if (character === ">") {
        break
      }
      cursor += 1
    }
    if (cursor >= input.length) {
      issues.push({ message: "This start tag has no closing >.", ...position })
      break
    }
    const raw = input.slice(start, cursor + 1)
    const tag = parseOpenTag(raw, position.line, position.column, issues)
    index = cursor + 1
    if (tag === undefined) continue
    const element: XmlElement = {
      type: "element",
      name: tag.name,
      openTag: raw,
      closeTag: `</${tag.name}>`,
      attributes: tag.attributes,
      selfClosing: tag.selfClosing,
      children: [],
      ...position,
    }
    if (stack.length === 0) {
      if (root === undefined) {
        root = element
        seenRoot = true
      } else {
        issues.push({ message: "An XML document can have only one root element.", ...position })
        ;(root.children as Array<XmlNode>).push(element)
      }
    } else {
      const parent = stack[stack.length - 1]
      if (parent !== undefined) (parent.children as Array<XmlNode>).push(element)
    }
    if (!tag.selfClosing) stack.push(element)
  }

  for (const open of stack) {
    issues.push({
      message: `The element <${open.name}> opened here is never closed.`,
      line: open.line,
      column: open.column,
    })
  }
  if (root === undefined) {
    issues.push({ message: "There is no root element.", line: 1, column: 1 })
    return { ok: false, issues, stats: emptyStats }
  }
  const document: XmlDocument = {
    prolog,
    root,
    epilog,
    stats: makeStats(root, prolog, epilog),
  }
  return { ok: issues.length === 0, document, issues, stats: document.stats }
}

/**
 * A text node is significant when it has visible characters, or when it is a
 * single-line whitespace run between inline elements. A newline plus
 * indentation is formatting noise and may be replaced; a plain space keeps
 * words apart and is preserved.
 */
const isSignificantText = (raw: string): boolean =>
  raw.trim().length > 0 || (raw.length > 0 && !raw.includes("\n"))

const hasText = (element: XmlElement): boolean =>
  element.children.some(
    (child) => (child.type === "text" && isSignificantText(child.raw)) || child.type === "cdata",
  )

const indentOf = (level: number, unit: string): string => unit.repeat(Math.max(0, level))

const renderInline = (node: XmlNode, keepComments: boolean): string => {
  if (node.type === "text" || node.type === "cdata") return node.raw
  if (node.type === "comment") return keepComments ? node.raw : ""
  if (node.type === "pi") return node.raw
  if (node.selfClosing) return node.openTag
  return `${node.openTag}${node.children
    .map((child) => renderInline(child, keepComments))
    .join("")}${node.closeTag}`
}

const renderPretty = (
  node: XmlNode,
  level: number,
  unit: string,
  keepComments: boolean,
): string => {
  const indent = indentOf(level, unit)
  if (node.type === "text") return `${indent}${node.raw.trim()}`
  if (node.type === "cdata") return `${indent}${node.raw}`
  if (node.type === "comment") return keepComments ? `${indent}${node.raw}` : ""
  if (node.type === "pi") return `${indent}${node.raw}`
  if (node.selfClosing) return `${indent}${node.openTag}`
  if (node.children.length === 0) return `${indent}${node.openTag}${node.closeTag}`
  if (hasText(node)) return `${indent}${renderInline(node, keepComments)}`
  const inner = node.children
    .map((child) => {
      if (child.type === "text") return ""
      return renderPretty(child, level + 1, unit, keepComments)
    })
    .filter((line) => line.trim().length > 0)
    .join("\n")
  return `${indent}${node.openTag}\n${inner}\n${indent}${node.closeTag}`
}

const renderCompact = (node: XmlNode, keepComments: boolean): string => {
  if (node.type === "text" || node.type === "cdata") return node.raw
  if (node.type === "comment") return keepComments ? node.raw : ""
  if (node.type === "pi") return node.raw
  if (node.selfClosing) return node.openTag
  const inline = hasText(node)
  const inner = node.children
    .map((child) => {
      if (child.type === "text" && child.raw.trim().length === 0 && !inline) return ""
      return renderCompact(child, keepComments)
    })
    .join("")
  return `${node.openTag}${inner}${node.closeTag}`
}

export const formatXml = (
  document: XmlDocument,
  options: { readonly indent: string; readonly keepComments: boolean },
): string => {
  const lines: Array<string> = []
  for (const node of document.prolog) {
    const line = renderPretty(node, 0, options.indent, options.keepComments)
    if (line.length > 0) lines.push(line)
  }
  lines.push(renderPretty(document.root, 0, options.indent, options.keepComments))
  for (const node of document.epilog) {
    const line = renderPretty(node, 0, options.indent, options.keepComments)
    if (line.length > 0) lines.push(line)
  }
  return lines.join("\n")
}

export const minifyXml = (document: XmlDocument, keepComments: boolean): string => {
  const prolog = document.prolog
    .map((node) => renderCompact(node, keepComments))
    .filter((value) => value.length > 0)
    .join("\n")
  const root = renderCompact(document.root, keepComments)
  const epilog = document.epilog
    .map((node) => renderCompact(node, keepComments))
    .filter((value) => value.length > 0)
    .join("\n")
  return [prolog, root, epilog].filter((value) => value.length > 0).join("\n")
}
