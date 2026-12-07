import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  HttpInputError,
  buildRequest,
  byteLength,
  effectiveHeaders,
  renderSnippet,
} from "./request.ts"

type HttpValues = ValuesOf<typeof meta.fields>

const errorTitle = (mode: HttpValues["mode"]): string =>
  mode === "import" ? "Check the cURL command." : "Check the request."

const compute = (values: HttpValues): Result => {
  try {
    const request = buildRequest(values)
    const snippet = renderSnippet(request, values.target)
    const stats: Array<readonly [string, string]> = [
      ["Method", request.method],
      ["URL", request.url],
      ["Headers", String(effectiveHeaders(request).length)],
      ["Body", request.body === undefined ? "None" : `${byteLength(request.body)} B`],
      [
        "Auth",
        request.auth.mode === "none" ? "None" : request.auth.mode === "basic" ? "Basic" : "Bearer",
      ],
    ]
    if (values.mode === "import") stats.push(["Source", "cURL command"])
    return {
      primaryText: snippet.code,
      blocks: [
        B.code(snippet.language, snippet.code, { fileName: snippet.fileName }),
        B.stats(stats),
      ],
    }
  } catch (cause) {
    if (cause instanceof HttpInputError) {
      return {
        blocks: [B.notice("error", errorTitle(values.mode), cause.message)],
      }
    }
    throw cause
  }
}

/**
 * Text-only request builder. The implementation never calls `fetch`, reads no
 * network resource and has no dependency beyond the toolkit.
 */
export default defineCompute(meta, { compute })
