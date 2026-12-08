import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "http-status",
  kind: "compute",
  layout: "form",
  icon: "link",
  output: "text",
  fields: {
    query: F.text("Status code or name", "404", {
      mono: true,
      placeholder: "404, 5xx, redirect or not found",
    }),
    family: F.choice(
      "Class",
      "any",
      [
        ["any", "Any class"],
        ["1xx", "1xx · Informational"],
        ["2xx", "2xx · Success"],
        ["3xx", "3xx · Redirection"],
        ["4xx", "4xx · Client error"],
        ["5xx", "5xx · Server error"],
      ],
      { control: "select" },
    ),
  },
  presets: [
    {
      slug: "http-status",
      name: "HTTP Status Codes",
      description:
        "Look up an HTTP status code, its meaning and the RFC that defines it, or browse a whole class.",
      category: "developer",
      keywords: ["http status codes", "http 404", "status code list", "http 500", "response codes"],
      copy: {
        example: "404 → Not Found, a 4xx client error defined by RFC 9110",
        howTo: [
          "Type a code such as 404, a class such as 5xx, or a phrase such as redirect",
          "Narrow the list by class when the search is broad",
          "Read the meaning and the RFC that defines the code",
        ],
        faq: [
          {
            q: "Is a status code an error code?",
            a: "Only the 4xx and 5xx classes are errors. A 3xx asks the client to look elsewhere, and a 2xx says the request worked.",
          },
          {
            q: "Why is 418 in the list?",
            a: "It is a real registered code from the teapot April Fools' RFC. It is kept for completeness, not because servers should return it.",
          },
          {
            q: "Does this page call any server?",
            a: "No. The table ships with the page and the lookup runs in this tab, so a request you are debugging is never sent anywhere.",
          },
        ],
      },
    },
  ],
})
