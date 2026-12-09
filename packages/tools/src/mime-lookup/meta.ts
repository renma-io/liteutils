import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "mime-lookup",
  kind: "compute",
  layout: "form",
  icon: "file",
  output: "text",
  fields: {
    query: F.text("Extension or MIME type", "png", {
      mono: true,
      placeholder: "png, .jpg, image/webp or text",
      hint: "A leading dot is ignored. A partial value lists every match.",
    }),
  },
  presets: [
    {
      slug: "mime-lookup",
      name: "MIME Type Lookup",
      description:
        "Find the media type for a file extension, or the usual extensions and charset for a MIME type.",
      category: "developer",
      alsoIn: ["files"],
      keywords: [
        "mime type lookup",
        "content type",
        "file extension mime",
        "media type",
        "mime types",
      ],
      copy: {
        example: "png → image/png, a binary image with the .png extension",
        howTo: [
          "Type an extension such as png, with or without the dot",
          "Or type a MIME type such as image/webp",
          "Read the media type, extensions, charset and compression note",
        ],
        faq: [
          {
            q: "Is the MIME type stored inside the file?",
            a: "Not usually. A MIME type comes from a lookup table or from the server's Content-Type header. Browsers and servers guess from the extension, so a renamed file can carry the wrong type.",
          },
          {
            q: "What does the charset note mean?",
            a: "For text formats, UTF-8 is the usual encoding on the web. Binary formats do not have a charset; their bytes have a format of their own.",
          },
          {
            q: "Why can several extensions share one MIME type?",
            a: "jpg and jpeg are the same JPEG format, and yaml and yml are the same YAML document. The lookup lists every extension it knows for a matching MIME type.",
          },
        ],
      },
    },
  ],
})
