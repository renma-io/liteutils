import { B, defineCompute } from "@liteutils/toolkit"
import { REGEX_LIBRARY, meta } from "./meta.ts"

const ALLOWED_FLAGS = "dgimsuvy"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : "The pattern could not be read."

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

/** Copied from the frozen legacy tester: keep every browser flag, dedupe and force global matching. */
const regexFrom = (pattern: string, rawFlags: string): RegexResult => {
  const normalized = Array.from(rawFlags.trim())
  const invalid = [...new Set(normalized.filter((flag) => !ALLOWED_FLAGS.includes(flag)))]
  if (invalid.length > 0) {
    return {
      ok: false,
      message: `Unknown regular expression flag${invalid.length === 1 ? "" : "s"}: ${invalid.join(", ")}`,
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

const groupsOf = (entry: RegExpExecArray): string => {
  const groups = entry.slice(1).map((group, index) => `$${index + 1}=${group ?? ""}`)
  for (const [name, group] of Object.entries(entry.groups ?? {})) {
    groups.push(`${name}=${group ?? ""}`)
  }
  return groups.length > 0 ? groups.join(", ") : "—"
}

export default defineCompute(meta, {
  compute: (values) => {
    const selected = values.library === "custom" ? undefined : REGEX_LIBRARY[values.library]
    const pattern = selected?.pattern ?? values.pattern
    const flags = selected?.flags ?? values.flags
    const parsed = regexFrom(pattern, flags)
    if (!parsed.ok) {
      return {
        blocks: [
          B.notice(
            "error",
            "That regular expression could not be read.",
            `Check the pattern and flags. ${parsed.message}`,
          ),
        ],
      }
    }

    const regex = parsed.regex
    const matches: Array<RegExpExecArray> = []
    let match: RegExpExecArray | null = regex.exec(values.text)
    while (match !== null) {
      matches.push(match)
      if (match[0].length === 0) regex.lastIndex += 1
      match = regex.exec(values.text)
    }
    regex.lastIndex = 0

    const rows = matches.map((entry, index) => {
      const location = lineColumnAt(values.text, entry.index)
      return [
        String(index + 1),
        `${location.line}:${location.column}`,
        `${entry.index}–${entry.index + entry[0].length}`,
        excerpt(entry[0]),
        groupsOf(entry),
      ]
    })
    const blocks = [
      B.metric("Matches", String(matches.length), {
        caption: `/${pattern}/${regex.flags} in ${values.text.length} characters`,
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
    ]

    if (values.replacement.length === 0) {
      return { primaryText: values.text, blocks }
    }
    const replaced = values.text.replace(regex, values.replacement)
    return {
      primaryText: replaced,
      blocks: [...blocks, B.code("text", replaced, { fileName: "replaced.txt" })],
    }
  },
})
