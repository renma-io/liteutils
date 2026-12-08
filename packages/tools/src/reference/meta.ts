import { F, defineMeta } from "@liteutils/toolkit"

/**
 * One reference implementation serves the three inventory rows. The set is
 * locked per preset; the query and row limit stay editable. The default limit
 * keeps the prerendered page inside the HTML budget while the full table is
 * one field change away.
 */
export const meta = defineMeta({
  id: "reference",
  kind: "compute",
  layout: "form",
  icon: "list",
  output: "text",
  fields: {
    set: F.choice("Reference", "ascii", [
      ["ascii", "ASCII"],
      ["git", "Git"],
      ["http-headers", "HTTP headers"],
    ]),
    query: F.text("Filter", "", {
      placeholder: "Try 65, commit, content-type",
      hint: "Every word must appear in the row. Leave empty to list from the start.",
    }),
    limit: F.number("Rows shown", 32, {
      min: 5,
      max: 128,
      step: 1,
      hint: "Raise this to see the rest of a long table. The ASCII table has 128 rows.",
    }),
  },
  presets: [
    {
      slug: "ascii-table",
      name: "ASCII Table",
      description:
        "Look up any ASCII code in decimal, hex, binary and character form with its standard name.",
      category: "developer",
      keywords: ["ascii table", "ascii codes", "ascii chart", "character codes", "hex ascii"],
      locked: { set: "ascii" },
      defaults: { query: "", limit: 128 },
      copy: {
        example: "65 · 0x41 · 01000001 · A · Latin capital letter A",
        howTo: [
          "Type a code, a character or part of a name",
          "Read the decimal, hex, binary and character columns",
          "Lower Rows shown when you only need the start of the table",
        ],
        faq: [
          {
            q: "Is this standard ASCII or extended ASCII?",
            a: "It is the 7-bit ASCII set, codes 0 to 127, which every modern system agrees on. Codes 128 to 255 belong to vendor code pages and are not one standard.",
          },
          {
            q: "What do the control abbreviations mean?",
            a: "Codes 0 to 31 and 127 are control characters such as NUL, LF and DEL. The table shows their three-letter abbreviation and full name; the character cell is not printable.",
          },
          {
            q: "Can I copy the whole table?",
            a: "Yes. The default view already lists all 128 codes; use Copy for a pipe-separated table with one row per code.",
          },
        ],
      },
    },
    {
      slug: "git-commands",
      name: "Git Command Reference",
      description: "Find the Git command for a task, with a short purpose and a copyable example.",
      category: "developer",
      keywords: [
        "git commands",
        "git cheat sheet",
        "git reference",
        "git examples",
        "git command list",
      ],
      locked: { set: "git" },
      defaults: { query: "", limit: 40 },
      copy: {
        example: "commit → git commit -m <msg> · record the staged changes",
        howTo: [
          "Type a task, command or flag in the filter",
          "Read the command and what it does",
          "Copy the example and adapt the path or branch",
        ],
        faq: [
          {
            q: "Are destructive commands included?",
            a: "A few are, clearly marked in their description. git reset --hard discards tracked changes; check git reflog and make a branch before using it.",
          },
          {
            q: "Which Git version do these assume?",
            a: "The examples use modern switch and restore commands that arrived in Git 2.23. Older installations can use checkout, but switch and restore are clearer about intent.",
          },
          {
            q: "Can I filter by a phrase?",
            a: "Yes. Every word in the filter must appear somewhere in the command, purpose or example, so “remote prune” narrows the list instead of matching either word alone.",
          },
        ],
      },
    },
    {
      slug: "http-headers-reference",
      name: "HTTP Headers Reference",
      description:
        "Look up request and response HTTP headers, their direction, purpose and an example value.",
      category: "developer",
      keywords: [
        "http headers",
        "http header list",
        "request headers",
        "response headers",
        "content-type header",
      ],
      locked: { set: "http-headers" },
      defaults: { query: "", limit: 40 },
      copy: {
        example: "Content-Type → both · the body's media type → application/json; charset=utf-8",
        howTo: [
          "Filter by a header name or purpose",
          "Check whether it belongs on a request, a response or both",
          "Copy the example value into your client or server",
        ],
        faq: [
          {
            q: "What does the Direction column mean?",
            a: "Request headers are sent by the client, response headers by the server, and Both can legitimately appear in either direction. Some, such as Content-Type, mean different things in each direction.",
          },
          {
            q: "Why is X-XSS-Protection not listed?",
            a: "It is obsolete and can introduce vulnerabilities in older browsers. Modern guidance is Content-Security-Policy plus X-Content-Type-Options: nosniff.",
          },
          {
            q: "Are header names case-sensitive?",
            a: "No. HTTP/1.1 field names are case-insensitive; HTTP/2 requires lowercase on the wire. The examples use the conventional capitalisation for readability.",
          },
        ],
      },
    },
  ],
})
