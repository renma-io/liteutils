/**
 * URL query primitives shared by the URL encoder and the URL tools.
 *
 * The functions are pure string handling so they load in a compute page and in
 * the Node suite. Malformed percent escapes are returned unchanged rather than
 * thrown; callers that want to warn about them can compare the decoded and
 * original values.
 */

export interface QueryPair {
  readonly key: string
  readonly value: string
  readonly raw: string
}

export const decodePercent = (value: string, plusAsSpace: boolean): string => {
  const prepared = plusAsSpace ? value.replaceAll("+", " ") : value
  try {
    return decodeURIComponent(prepared)
  } catch {
    return value
  }
}

export const queryStringOf = (value: string): string | null => {
  const question = value.indexOf("?")
  if (question >= 0) {
    const fragment = value.indexOf("#", question + 1)
    return value.slice(question + 1, fragment === -1 ? undefined : fragment)
  }
  if (value.startsWith("?")) return value.slice(1)
  if (value.includes("=")) return value
  return null
}

export const queryPairs = (query: string, plusAsSpace: boolean): Array<QueryPair> =>
  query
    .split("&")
    .filter((part) => part.length > 0)
    .map((part) => {
      const equals = part.indexOf("=")
      const rawKey = equals === -1 ? part : part.slice(0, equals)
      const rawValue = equals === -1 ? "" : part.slice(equals + 1)
      return {
        key: decodePercent(rawKey, plusAsSpace),
        value: decodePercent(rawValue, plusAsSpace),
        raw: part,
      }
    })
