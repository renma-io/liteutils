/** A local reference table. Descriptions are our own one-line summaries. */

export interface StatusEntry {
  readonly code: number
  readonly name: string
  readonly description: string
  readonly rfc: string
}

export type StatusFamily = "any" | "1xx" | "2xx" | "3xx" | "4xx" | "5xx"

export const STATUSES: ReadonlyArray<StatusEntry> = [
  {
    code: 100,
    name: "Continue",
    description: "The server received the request headers and the client may send the body.",
    rfc: "RFC 9110",
  },
  {
    code: 101,
    name: "Switching Protocols",
    description: "The server is changing to the protocol the client asked for, such as WebSocket.",
    rfc: "RFC 9110",
  },
  {
    code: 102,
    name: "Processing",
    description: "The server accepted the request but has not finished it yet.",
    rfc: "RFC 2518",
  },
  {
    code: 103,
    name: "Early Hints",
    description: "The server sends likely response headers while it prepares the final response.",
    rfc: "RFC 8297",
  },
  {
    code: 200,
    name: "OK",
    description: "The request succeeded and the response carries the result.",
    rfc: "RFC 9110",
  },
  {
    code: 201,
    name: "Created",
    description: "The request created a resource; the response usually names its location.",
    rfc: "RFC 9110",
  },
  {
    code: 202,
    name: "Accepted",
    description: "The request was accepted for processing, but the work is not finished.",
    rfc: "RFC 9110",
  },
  {
    code: 203,
    name: "Non-Authoritative Information",
    description: "The response came from a transforming proxy rather than the origin server.",
    rfc: "RFC 9110",
  },
  {
    code: 204,
    name: "No Content",
    description: "The request succeeded and there is no response body to send.",
    rfc: "RFC 9110",
  },
  {
    code: 205,
    name: "Reset Content",
    description: "The request succeeded and the client should reset the document view.",
    rfc: "RFC 9110",
  },
  {
    code: 206,
    name: "Partial Content",
    description: "The server is returning part of the resource, usually for a range request.",
    rfc: "RFC 9110",
  },
  {
    code: 207,
    name: "Multi-Status",
    description: "The response body contains separate status codes for several sub-requests.",
    rfc: "RFC 4918",
  },
  {
    code: 208,
    name: "Already Reported",
    description: "A WebDAV binding was already listed in an earlier part of the response.",
    rfc: "RFC 5842",
  },
  {
    code: 226,
    name: "IM Used",
    description: "The server applied instance manipulations to the selected representation.",
    rfc: "RFC 3229",
  },
  {
    code: 300,
    name: "Multiple Choices",
    description: "The resource has several representations and the client must choose one.",
    rfc: "RFC 9110",
  },
  {
    code: 301,
    name: "Moved Permanently",
    description: "The resource has a new permanent URL; clients should update their links.",
    rfc: "RFC 9110",
  },
  {
    code: 302,
    name: "Found",
    description: "The resource is temporarily at another URL; the method may change on follow.",
    rfc: "RFC 9110",
  },
  {
    code: 303,
    name: "See Other",
    description: "The client should fetch another URL with a GET request.",
    rfc: "RFC 9110",
  },
  {
    code: 304,
    name: "Not Modified",
    description: "The cached copy is still valid, so no body is sent.",
    rfc: "RFC 9110",
  },
  {
    code: 305,
    name: "Use Proxy",
    description: "The request must go through the proxy named in the response.",
    rfc: "RFC 9110",
  },
  {
    code: 307,
    name: "Temporary Redirect",
    description: "The resource is temporarily elsewhere and the original method must be kept.",
    rfc: "RFC 9110",
  },
  {
    code: 308,
    name: "Permanent Redirect",
    description: "The resource has moved permanently and the original method must be kept.",
    rfc: "RFC 7538",
  },
  {
    code: 400,
    name: "Bad Request",
    description: "The request is malformed or cannot be understood by the server.",
    rfc: "RFC 9110",
  },
  {
    code: 401,
    name: "Unauthorized",
    description: "The request needs authentication, or the supplied credentials failed.",
    rfc: "RFC 9110",
  },
  {
    code: 402,
    name: "Payment Required",
    description: "Reserved for future use; some payment APIs use it for an unpaid account.",
    rfc: "RFC 9110",
  },
  {
    code: 403,
    name: "Forbidden",
    description: "The server understood the request but refuses to perform it.",
    rfc: "RFC 9110",
  },
  {
    code: 404,
    name: "Not Found",
    description: "The server cannot find a current representation for the target URL.",
    rfc: "RFC 9110",
  },
  {
    code: 405,
    name: "Method Not Allowed",
    description: "The URL exists but does not support this HTTP method.",
    rfc: "RFC 9110",
  },
  {
    code: 406,
    name: "Not Acceptable",
    description: "The server cannot produce a response that matches the client's accept headers.",
    rfc: "RFC 9110",
  },
  {
    code: 407,
    name: "Proxy Authentication Required",
    description: "The client must authenticate with the proxy before the request can proceed.",
    rfc: "RFC 9110",
  },
  {
    code: 408,
    name: "Request Timeout",
    description: "The server did not receive a complete request within its time limit.",
    rfc: "RFC 9110",
  },
  {
    code: 409,
    name: "Conflict",
    description: "The request conflicts with the current state of the resource.",
    rfc: "RFC 9110",
  },
  {
    code: 410,
    name: "Gone",
    description: "The resource was intentionally removed and will not be restored.",
    rfc: "RFC 9110",
  },
  {
    code: 411,
    name: "Length Required",
    description: "The request must include a Content-Length header.",
    rfc: "RFC 9110",
  },
  {
    code: 412,
    name: "Precondition Failed",
    description: "A condition in the request headers was false on the server.",
    rfc: "RFC 9110",
  },
  {
    code: 413,
    name: "Content Too Large",
    description: "The request body is larger than the server is willing to accept.",
    rfc: "RFC 9110",
  },
  {
    code: 414,
    name: "URI Too Long",
    description: "The request target is longer than the server will process.",
    rfc: "RFC 9110",
  },
  {
    code: 415,
    name: "Unsupported Media Type",
    description: "The request body uses a format the server does not support.",
    rfc: "RFC 9110",
  },
  {
    code: 416,
    name: "Range Not Satisfiable",
    description: "The requested byte range cannot be served for this resource.",
    rfc: "RFC 9110",
  },
  {
    code: 417,
    name: "Expectation Failed",
    description: "The server cannot meet the expectation named in the request.",
    rfc: "RFC 9110",
  },
  {
    code: 418,
    name: "I'm a Teapot",
    description: "An April Fools' status for a server that is short and stout; not a real refusal.",
    rfc: "RFC 2324",
  },
  {
    code: 421,
    name: "Misdirected Request",
    description: "The request reached a server that cannot answer for this authority.",
    rfc: "RFC 9110",
  },
  {
    code: 422,
    name: "Unprocessable Content",
    description: "The request is well formed but its instructions cannot be processed.",
    rfc: "RFC 9110",
  },
  {
    code: 423,
    name: "Locked",
    description: "The target resource is locked by another WebDAV operation.",
    rfc: "RFC 4918",
  },
  {
    code: 424,
    name: "Failed Dependency",
    description: "The request failed because an earlier request it depended on failed.",
    rfc: "RFC 4918",
  },
  {
    code: 425,
    name: "Too Early",
    description: "The server refuses to risk replaying a request that arrived too early.",
    rfc: "RFC 8470",
  },
  {
    code: 426,
    name: "Upgrade Required",
    description: "The client must switch to a newer protocol before the server will proceed.",
    rfc: "RFC 9110",
  },
  {
    code: 428,
    name: "Precondition Required",
    description: "The server requires the request to be conditional to avoid lost updates.",
    rfc: "RFC 6585",
  },
  {
    code: 429,
    name: "Too Many Requests",
    description: "The client sent too many requests in a given amount of time.",
    rfc: "RFC 6585",
  },
  {
    code: 431,
    name: "Request Header Fields Too Large",
    description: "The request headers exceed the server's size limit.",
    rfc: "RFC 6585",
  },
  {
    code: 451,
    name: "Unavailable For Legal Reasons",
    description: "The resource is withheld because of a legal demand.",
    rfc: "RFC 7725",
  },
  {
    code: 500,
    name: "Internal Server Error",
    description: "The server hit an unexpected condition and could not finish the request.",
    rfc: "RFC 9110",
  },
  {
    code: 501,
    name: "Not Implemented",
    description: "The server does not support the functionality the request needs.",
    rfc: "RFC 9110",
  },
  {
    code: 502,
    name: "Bad Gateway",
    description: "A gateway or proxy received an invalid response from an upstream server.",
    rfc: "RFC 9110",
  },
  {
    code: 503,
    name: "Service Unavailable",
    description: "The server is temporarily unable to handle the request, often from load.",
    rfc: "RFC 9110",
  },
  {
    code: 504,
    name: "Gateway Timeout",
    description: "A gateway or proxy did not get a response from an upstream server in time.",
    rfc: "RFC 9110",
  },
  {
    code: 505,
    name: "HTTP Version Not Supported",
    description: "The server does not support the HTTP version used in the request.",
    rfc: "RFC 9110",
  },
  {
    code: 506,
    name: "Variant Also Negotiates",
    description: "Content negotiation is misconfigured for the target resource.",
    rfc: "RFC 2295",
  },
  {
    code: 507,
    name: "Insufficient Storage",
    description: "The server cannot store the representation needed to finish the request.",
    rfc: "RFC 4918",
  },
  {
    code: 508,
    name: "Loop Detected",
    description: "The server found an infinite loop while processing a WebDAV request.",
    rfc: "RFC 5842",
  },
  {
    code: 510,
    name: "Not Extended",
    description: "The request needs further extensions before the server will act on it.",
    rfc: "RFC 2774",
  },
  {
    code: 511,
    name: "Network Authentication Required",
    description:
      "The client must authenticate to gain network access, usually at a captive portal.",
    rfc: "RFC 6585",
  },
]

export const familyOf = (code: number): Exclude<StatusFamily, "any"> =>
  code >= 500 ? "5xx" : code >= 400 ? "4xx" : code >= 300 ? "3xx" : code >= 200 ? "2xx" : "1xx"

export const familyName = (family: Exclude<StatusFamily, "any">): string =>
  family === "1xx"
    ? "Informational"
    : family === "2xx"
      ? "Success"
      : family === "3xx"
        ? "Redirection"
        : family === "4xx"
          ? "Client error"
          : "Server error"

export const lookupStatuses = (query: string, family: StatusFamily): ReadonlyArray<StatusEntry> => {
  const text = query.trim().toLowerCase()
  const inFamily = STATUSES.filter((entry) => family === "any" || familyOf(entry.code) === family)
  if (/^[1-5]\d\d$/u.test(text)) {
    return inFamily.filter((entry) => String(entry.code) === text)
  }
  if (/^[1-5]xx$/u.test(text)) {
    return inFamily.filter((entry) => familyOf(entry.code) === text)
  }
  if (text.length === 0 || text === "all") return inFamily
  return inFamily.filter(
    (entry) =>
      entry.name.toLowerCase().includes(text) ||
      entry.description.toLowerCase().includes(text) ||
      String(entry.code).startsWith(text),
  )
}
