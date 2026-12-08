import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { filterEntries, referenceSet, referenceText } from "./reference.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const set = referenceSet(values.set)
    const matched = filterEntries(set.entries, values.query)
    const limit = Math.min(128, Math.max(5, Math.round(values.limit)))
    const shown = matched.slice(0, limit)
    const text = referenceText(set, shown)
    if (matched.length === 0) {
      return {
        primaryText: text,
        blocks: [
          B.notice(
            "info",
            "No matching entries",
            `No row in the ${set.title} contains every word in “${values.query}”. Clear a word or try a shorter filter.`,
          ),
          B.stats([
            ["Entries", String(set.entries.length)],
            ["Matching", "0"],
            ["Shown", "0"],
          ]),
        ],
      }
    }
    return {
      primaryText: text,
      blocks: [
        B.table(
          set.columns,
          shown.map((entry) => entry.cells),
          { csvName: `${set.id}.csv` },
        ),
        B.stats([
          ["Entries", String(set.entries.length)],
          ["Matching", String(matched.length)],
          ["Shown", String(shown.length)],
        ]),
        ...(matched.length > shown.length
          ? [
              B.notice(
                "info",
                "More rows are available",
                `Showing ${shown.length} of ${matched.length} matching rows. Raise Rows shown to see the rest.`,
              ),
            ]
          : []),
      ],
    }
  },
})
