import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const ALLOWED_FLAGS = "dgimsuvy"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The pattern could not be read."

const invalid = (title: string, detail: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, detail)],
})

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")

const lineColumnAt = (
  source: string,
  index: number,
): { readonly line: number; readonly column: number } => {
  const prefix = source.slice(0, index)
  const lastBreak = prefix.lastIndexOf("\n")
  return {
    line: prefix.split("\n").length,
    column: index - lastBreak,
  }
}

const excerpt = (value: string, maximum = 80): string => {
  const clipped = value.length <= maximum ? value : `${value.slice(0, maximum)}…`
  return JSON.stringify(clipped) ?? '""'
}

type RegexResult =
  | { readonly ok: true; readonly regex: RegExp }
  | { readonly ok: false; readonly message: string }

const regexFrom = (pattern: string, rawFlags: string): RegexResult => {
  const normalized = Array.from(rawFlags.trim())
  const invalidFlags = [...new Set(normalized.filter((flag) => !ALLOWED_FLAGS.includes(flag)))]
  if (invalidFlags.length > 0) {
    return {
      ok: false,
      message: `Unknown regular expression flag${invalidFlags.length === 1 ? "" : "s"}: ${invalidFlags.join(", ")}.`,
    }
  }
  const unique = [...new Set(normalized)].join("")
  const flags = unique.includes("g") ? unique : `${unique}g`
  try {
    return { ok: true, regex: new RegExp(pattern, flags) }
  } catch (cause) {
    return { ok: false, message: `Invalid regular expression: ${messageOf(cause)}` }
  }
}

const matchesOf = (text: string, regex: RegExp): ReadonlyArray<RegExpExecArray> => {
  const matches: Array<RegExpExecArray> = []
  let match: RegExpExecArray | null = regex.exec(text)
  while (match !== null) {
    matches.push(match)
    if (match[0].length === 0) regex.lastIndex += 1
    match = regex.exec(text)
  }
  regex.lastIndex = 0
  return matches
}

const groupsOf = (entry: RegExpExecArray): string => {
  const groups = entry.slice(1).map((group, index) => `$${index + 1}=${group ?? ""}`)
  for (const [name, group] of Object.entries(entry.groups ?? {})) {
    groups.push(`${name}=${group ?? ""}`)
  }
  return groups.length > 0 ? groups.join(", ") : "—"
}

const escapeResult = (text: string) => {
  const escaped = escapeRegex(text)
  return {
    primaryText: escaped,
    blocks: [
      B.code("text", escaped, { fileName: "escaped-regex.txt" }),
      B.stats([
        ["Characters", String(text.length)],
        ["Escaped characters", String((escaped.match(/\\/gu) ?? []).length)],
      ]),
    ],
  }
}

const extractResult = (text: string, pattern: string, flags: string) => {
  const parsed = regexFrom(pattern, flags)
  if (!parsed.ok) return invalid("That regular expression could not be read.", parsed.message)
  const matches = matchesOf(text, parsed.regex)
  const rows = matches.map((entry, index) => {
    const location = lineColumnAt(text, entry.index)
    return [
      String(index + 1),
      `${location.line}:${location.column}`,
      `${entry.index}–${entry.index + entry[0].length}`,
      excerpt(entry[0]),
      groupsOf(entry),
    ]
  })
  return {
    primaryText: matches.map((entry) => entry[0]).join("\n"),
    blocks: [
      B.metric("Matches", String(matches.length), {
        caption: `/${pattern}/${parsed.regex.flags} in ${text.length} characters`,
      }),
      ...(matches.length === 0
        ? [B.notice("info", "No matches.", "Try a simpler pattern or check the flags.")]
        : [
            B.table(
              [
                { label: "Match", align: "end" },
                { label: "Line" },
                { label: "Index" },
                { label: "Text" },
                { label: "Groups" },
              ],
              rows,
              { csvName: "regex-matches.csv", title: "Every match" },
            ),
          ]),
    ],
  }
}

const splitResult = (text: string, pattern: string, flags: string, keepDelimiters: boolean) => {
  const parsed = regexFrom(pattern, flags)
  if (!parsed.ok) return invalid("That regular expression could not be read.", parsed.message)
  const pieces: Array<string> = []
  const rows: Array<ReadonlyArray<string>> = []
  let last = 0
  for (const entry of matchesOf(text, parsed.regex)) {
    pieces.push(text.slice(last, entry.index))
    if (keepDelimiters && entry[0].length > 0) pieces.push(entry[0])
    last = entry.index + entry[0].length
  }
  pieces.push(text.slice(last))
  pieces.forEach((piece, index) => {
    rows.push([String(index + 1), String(piece.length), excerpt(piece)])
  })
  return {
    primaryText: pieces.join("\n"),
    blocks: [
      B.metric("Pieces", String(pieces.length), {
        caption: `/${pattern}/${parsed.regex.flags} in ${text.length} characters`,
      }),
      B.table(["Piece", { label: "Length", align: "end" }, "Preview"], rows, {
        csvName: "regex-pieces.csv",
        title: "Split pieces",
      }),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) {
      return invalid(
        values.mode === "escape" ? "Enter the text to escape." : "Enter the text to search.",
        "Paste text into the input, or drop a .txt, .md, .json or .csv file.",
      )
    }
    switch (values.mode) {
      case "escape":
        return escapeResult(values.text)
      case "extract":
        return extractResult(values.text, values.pattern, values.flags)
      case "split":
        return splitResult(values.text, values.pattern, values.flags, values.keepDelimiters)
      default:
        return invalid("Choose a mode.", "Pick escape, extract matches or split.")
    }
  },
})
