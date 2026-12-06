import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_OUTPUT_NAME = "flat.pdf"

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

/**
 * Replaces the frozen form flattener. The toggle ids, defaults and output name
 * are the old ones; a filled form becomes fixed page content.
 */
export const meta = defineMeta({
  id: "pdf-flatten",
  kind: "job",
  icon: "layers",
  fields: {
    updateAppearances: F.toggle("Update field appearances", true, {
      hint: "Refresh the visible field values before flattening.",
    }),
    removeMetadata: F.toggle("Remove document info", false),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Flatten",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-flatten",
      name: "Flatten PDF Form",
      description:
        "Turn filled-in form fields into fixed page content so the form no longer changes.",
      category: "pdf",
      keywords: ["flatten pdf", "flatten form", "lock pdf form", "make pdf read only"],
      copy: {
        example: "A filled application form → a read-only PDF",
        howTo: [
          "Drop the PDF with a filled form",
          "Keep field appearances fresh unless the form already looks right",
          "Flatten, then download the read-only copy",
        ],
        faq: [
          {
            q: "Can the recipient still edit the fields?",
            a: "No. Flattening replaces every interactive field with fixed page content.",
          },
          {
            q: "What if the PDF has no form fields?",
            a: "The pages are exported unchanged, and the result says no interactive fields were found.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    updateAppearances: booleanOption(options["updateAppearances"], true),
    removeMetadata: booleanOption(options["removeMetadata"], false),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
