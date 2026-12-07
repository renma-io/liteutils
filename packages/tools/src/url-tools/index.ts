import { B, defineCompute, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  UrlInputError,
  buildQueryUrl,
  buildUtmUrl,
  cleanUrl,
  parseAbsoluteUrl,
  parseQueryInput,
  splitQueryLines,
  type UtmResult,
} from "./url.ts"

type UrlValues = ValuesOf<typeof meta.fields>
type PairLike = { readonly key: string; readonly value: string }

const queryTable = (pairs: ReadonlyArray<PairLike>, title: string): Block | undefined =>
  pairs.length === 0
    ? undefined
    : B.table(
        [{ label: "Key" }, { label: "Value" }],
        pairs.map((pair) => [pair.key, pair.value]),
        { csvName: "query-parameters.csv", title },
      )

const malformedNotice = (malformed: boolean): Block | undefined =>
  malformed
    ? B.notice(
        "warn",
        "Some escapes could not be decoded.",
        "A broken percent escape was kept literally so the rest of the query still parses. Check the value for a missing or invalid % pair.",
      )
    : undefined

const uniqueKeyCount = (pairs: ReadonlyArray<PairLike>): number =>
  new Set(pairs.map((pair) => pair.key)).size

const errorResult = (cause: unknown): Result => ({
  blocks: [
    B.notice(
      "error",
      cause instanceof UrlInputError ? cause.headline : "The URL could not be built.",
      cause instanceof Error && cause.message.trim().length > 0
        ? cause.message
        : "Check the URL and try again.",
    ),
  ],
})

const buildQueryResult = (values: UrlValues): Result => {
  const pairs = splitQueryLines(values.params)
  const url = buildQueryUrl(values.input, pairs, {
    action: values.queryAction,
    spaceAsPlus: values.spaceAsPlus,
    sort: values.sortParams,
  })
  const table =
    pairs.length === 0
      ? undefined
      : B.table(
          [{ label: "Key" }, { label: "Value" }],
          pairs.map((pair) => [pair.key, pair.value]),
          { csvName: "query-parameters.csv", title: `Parameters (${pairs.length})` },
        )
  return {
    primaryText: url,
    blocks: [
      B.code("text", url, { fileName: "query-url.txt" }),
      B.stats([
        ["Action", values.queryAction === "append" ? "Append to the existing query" : "Replace the existing query"],
        ["Parameters", `${pairs.length} ${pairs.length === 1 ? "pair" : "pairs"}`],
        ["Spaces", values.spaceAsPlus ? "As +" : "As %20"],
        ["Sorting", values.sortParams ? "By decoded key" : "Original order"],
      ]),
      ...(table === undefined ? [] : [table]),
    ],
  }
}

const parseQueryResult = (values: UrlValues): Result => {
  const parsed = parseQueryInput(values.input, values.plusAsSpace)
  const decoded = parsed.pairs.map((pair) => `${pair.key}=${pair.value}`).join("&")
  const table = queryTable(parsed.pairs, `Query parameters (${parsed.pairs.length})`)
  const warn = malformedNotice(parsed.malformed)
  const empty =
    parsed.pairs.length === 0
      ? B.notice(
          "warn",
          "No parameters found.",
          "The query part is empty. Add key=value pairs or paste a URL with a non-empty query.",
        )
      : undefined
  return {
    primaryText: decoded,
    blocks: [
      B.code("text", decoded, { fileName: "query-parameters.txt" }),
      B.stats([
        ["Parameters", String(parsed.pairs.length)],
        ["Unique keys", String(uniqueKeyCount(parsed.pairs))],
        ["Spaces", values.plusAsSpace ? "+ decodes as space" : "+ stays literal"],
      ]),
      ...(table === undefined ? [] : [table]),
      ...(empty === undefined ? [] : [empty]),
      ...(warn === undefined ? [] : [warn]),
    ],
  }
}

const parseUrlResult = (values: UrlValues): Result => {
  const parsed = parseAbsoluteUrl(values.input)
  const table = queryTable(parsed.query.pairs, `Query parameters (${parsed.query.pairs.length})`)
  const warn = malformedNotice(parsed.query.malformed)
  const credential = parsed.username.length > 0 ? parsed.username : "—"
  return {
    primaryText: parsed.href,
    blocks: [
      B.code("text", parsed.href, { fileName: "parsed-url.txt" }),
      B.stats([
        ["Scheme", parsed.protocol.replace(/:$/u, "")],
        ["Host", parsed.host.length === 0 ? "—" : parsed.host],
        ["Path", parsed.pathname.length === 0 ? "/" : parsed.pathname],
        ["Username", credential],
        ["Query", `${parsed.query.pairs.length} ${parsed.query.pairs.length === 1 ? "pair" : "pairs"}`],
        ["Fragment", parsed.hash.length === 0 ? "—" : parsed.hash],
      ]),
      ...(table === undefined ? [] : [table]),
      ...(warn === undefined ? [] : [warn]),
    ],
  }
}

const cleanResult = (values: UrlValues, utmOnly: boolean): Result => {
  const cleaned = cleanUrl(values.input, {
    utmOnly,
    removeEmpty: values.removeEmpty,
    removeFragment: values.removeFragment,
    sort: values.sortParams,
  })
  const removedTable = queryTable(cleaned.removed, `Removed parameters (${cleaned.removed.length})`)
  const warn = malformedNotice(cleaned.malformed)
  const empty =
    cleaned.removed.length === 0
      ? B.notice(
          "info",
          "Nothing to remove.",
          utmOnly
            ? "This URL has no utm_* parameters. Other parameters were left untouched."
            : "This URL has no known tracking parameters. Other parameters were left untouched.",
        )
      : undefined
  return {
    primaryText: cleaned.url,
    blocks: [
      B.code("text", cleaned.url, { fileName: "clean-url.txt" }),
      B.stats([
        ["Removed", `${cleaned.removed.length} ${cleaned.removed.length === 1 ? "parameter" : "parameters"}`],
        ["Kept", `${cleaned.kept} ${cleaned.kept === 1 ? "parameter" : "parameters"}`],
        ["Fragment", values.removeFragment ? "Removed" : "Preserved"],
      ]),
      ...(removedTable === undefined ? [] : [removedTable]),
      ...(empty === undefined ? [] : [empty]),
      ...(warn === undefined ? [] : [warn]),
    ],
  }
}

const utmTable = (result: UtmResult): Block =>
  B.table(
    [{ label: "Campaign field" }, { label: "Value" }],
    result.parameters.map((pair) => [pair.key.replace(/^utm_/u, ""), pair.value]),
    { csvName: "utm-parameters.csv", title: "Campaign parameters" },
  )

const buildUtmResult = (values: UrlValues): Result => {
  const built = buildUtmUrl(
    values.input,
    {
      source: values.utmSource,
      medium: values.utmMedium,
      campaign: values.utmCampaign,
      term: values.utmTerm,
      content: values.utmContent,
    },
    values.spaceAsPlus,
  )
  return {
    primaryText: built.url,
    blocks: [
      B.code("text", built.url, { fileName: "utm-url.txt" }),
      B.stats([
        ["Source", values.utmSource.trim()],
        ["Medium", values.utmMedium.trim()],
        ["Campaign", values.utmCampaign.trim()],
        ["Term", values.utmTerm.trim().length === 0 ? "—" : values.utmTerm.trim()],
        ["Content", values.utmContent.trim().length === 0 ? "—" : values.utmContent.trim()],
        ["Replaced", `${built.removed.length} old UTM ${built.removed.length === 1 ? "tag" : "tags"}`],
      ]),
      utmTable(built),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      switch (values.mode) {
        case "query":
          return buildQueryResult(values)
        case "parse":
          return values.parseView === "query" ? parseQueryResult(values) : parseUrlResult(values)
        case "clean":
          return cleanResult(values, values.cleanView === "utm")
        case "utm":
          return buildUtmResult(values)
        default:
          return errorResult(new Error("Choose a URL operation."))
      }
    } catch (cause) {
      return errorResult(cause)
    }
  },
})
