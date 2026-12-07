import { B, defineCompute } from "@liteutils/toolkit"
import { decodePercent, queryPairs, queryStringOf, type QueryPair } from "../_shared/urlQuery.ts"
import { meta } from "./meta.ts"

const queryTable = (pairs: ReadonlyArray<QueryPair>) =>
  pairs.length === 0
    ? undefined
    : B.table(
        [{ label: "Key" }, { label: "Value" }],
        pairs.map((pair) => [pair.key, pair.value]),
        { csvName: "query-parameters.csv", title: `Query parameters (${pairs.length})` },
      )

const decodeFullUrl = (value: string, plusAsSpace: boolean): string => {
  const hashIndex = value.indexOf("#")
  const beforeHash = hashIndex === -1 ? value : value.slice(0, hashIndex)
  const hash = hashIndex === -1 ? null : decodePercent(value.slice(hashIndex + 1), plusAsSpace)
  const question = beforeHash.indexOf("?")
  const base = question === -1 ? beforeHash : beforeHash.slice(0, question)
  const query = question === -1 ? null : beforeHash.slice(question + 1)
  let decodedBase: string
  try {
    decodedBase = decodeURI(base)
  } catch {
    decodedBase = base
  }
  const decodedQuery =
    query === null
      ? null
      : queryPairs(query, plusAsSpace)
          .map((pair) => {
            const equals = pair.raw.indexOf("=")
            return equals === -1 ? pair.key : `${pair.key}=${pair.value}`
          })
          .join("&")
  return `${decodedBase}${decodedQuery === null ? "" : `?${decodedQuery}`}${hash === null ? "" : `#${hash}`}`
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            values.direction === "encode"
              ? "Paste text or a URL to encode."
              : "Paste an encoded URL or value first.",
          ),
        ],
      }
    }

    const full = values.mode === "full"
    const query = queryStringOf(values.text)

    if (values.direction === "encode") {
      let encoded: string
      try {
        encoded = full ? encodeURI(values.text) : encodeURIComponent(values.text)
      } catch {
        return {
          blocks: [
            B.notice(
              "error",
              "This text cannot be percent-encoded.",
              "It contains a lone surrogate or another character the browser cannot encode.",
            ),
          ],
        }
      }
      if (values.spaceAsPlus) encoded = encoded.replaceAll("%20", "+")
      const pairs = query === null ? [] : queryPairs(query, true)
      const table = queryTable(pairs)
      return {
        primaryText: encoded,
        blocks: [
          B.code("text", encoded, { fileName: "encoded.txt" }),
          B.stats([
            ["Scope", full ? "Whole URL" : "Component or value"],
            ["Length", `${values.text.length} → ${encoded.length} characters`],
            ["Spaces", values.spaceAsPlus ? "As +" : "As %20"],
          ]),
          ...(table === undefined ? [] : [table]),
        ],
      }
    }

    const plusAsSpace = values.plusAsSpace
    const decoded = full
      ? decodeFullUrl(values.text, plusAsSpace)
      : decodePercent(values.text, plusAsSpace)
    const pairs = query === null ? [] : queryPairs(query, plusAsSpace)
    const table = queryTable(pairs)
    return {
      primaryText: decoded,
      blocks: [
        B.code("text", decoded, { fileName: "decoded.txt" }),
        B.stats([
          ["Scope", full ? "Whole URL" : "Component or value"],
          ["Length", `${values.text.length} → ${decoded.length} characters`],
          ["Plus signs", plusAsSpace ? "Spaces" : "Literal"],
        ]),
        ...(table === undefined ? [] : [table]),
      ],
    }
  },
})
