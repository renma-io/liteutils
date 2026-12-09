import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { charsetOf, isCompressible, lookupMime } from "./mime.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const lookup = lookupMime(values.query)
    if (lookup.exact !== undefined) {
      const entry = lookup.exact
      const extensions = lookup.extensions.length > 0 ? lookup.extensions.join(", ") : entry.ext
      return {
        primaryText: [
          `${entry.ext} → ${entry.mime}`,
          entry.description,
          `${entry.type} · ${charsetOf(entry.mime)}`,
        ].join("\n"),
        blocks: [
          B.metric("MIME type", entry.mime, { caption: entry.description }),
          B.stats([
            ["Extension", extensions],
            ["Type", entry.type],
            ["Charset", charsetOf(entry.mime)],
            ["Compressible", isCompressible(entry.mime) ? "Usually benefits" : "Not usually"],
          ]),
          B.notice(
            "info",
            "A label, not a guarantee.",
            "The extension and the server header are claims. Inspect the first bytes of an unknown file if the type matters.",
          ),
        ],
      }
    }
    if (lookup.matches.length > 0) {
      return {
        primaryText: lookup.matches
          .slice(0, 40)
          .map((entry) => `${entry.ext} → ${entry.mime}`)
          .join("\n"),
        blocks: [
          B.metric("Matches", String(lookup.matches.length), {
            caption: `for “${values.query.trim()}”`,
          }),
          B.table(
            ["Extension", "MIME type", "Kind", "Description"],
            lookup.matches.map((entry) => [entry.ext, entry.mime, entry.type, entry.description]),
            { title: "Matching types", csvName: "mime-types.csv" },
          ),
        ],
      }
    }
    return {
      blocks: [
        B.notice(
          "error",
          "No MIME type matches that value.",
          "Try an extension such as png, a MIME type such as image/png, or a word such as image.",
        ),
      ],
    }
  },
})
