import { defineMeta } from "@liteutils/toolkit"

/**
 * Cleans a batch of JPEG and PNG files by removing metadata chunks only. This
 * page produces files, so it is a separate implementation from the read-only
 * image-metadata inspector: one `produces` contract cannot be both JSON and
 * image files.
 */
export const meta = defineMeta({
  id: "remove-metadata",
  kind: "job",
  icon: "shield",
  fields: {},
  accepts: {
    tokens: ["image"],
    mimes: ["image/jpeg", "image/png"],
    extensions: [".jpg", ".jpeg", ".png"],
    multiple: true,
    min: 1,
  },
  sample: "image",
  primaryAction: "Strip metadata",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "remove-metadata",
      name: "Remove Metadata",
      description:
        "Strip EXIF, GPS, comments and PNG text from one or many JPEG or PNG files without re-encoding.",
      category: "images",
      alsoIn: ["security"],
      keywords: [
        "remove metadata",
        "strip exif",
        "remove gps from photos",
        "batch exif remover",
        "png metadata",
      ],
      copy: {
        example: "A folder of phone photos → clean copies with no camera or location data",
        howTo: [
          "Drop one or more JPEG or PNG files",
          "Strip the metadata",
          "Download the cleaned copies; pixels and compression bytes are unchanged",
        ],
        faq: [
          {
            q: "Does this re-compress the images?",
            a: "No. Only JPEG APP1/APP2/COM segments and PNG text/eXIf chunks are removed. The remaining image data is copied as-is.",
          },
          {
            q: "Which files can be cleaned?",
            a: "JPEG and PNG, because those are the containers this scanner understands. Convert another format to PNG first, then clean it here.",
          },
          {
            q: "What if one file fails?",
            a: "The rest of the batch still finishes. The failed file is listed with the reason, and a ZIP is offered when more than one file succeeds.",
          },
        ],
      },
    },
  ],
})
