import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <!-- exported from a drawing app -->
  <metadata>made on a laptop</metadata>
  <title>Sun stamp</title>
  <circle cx="60" cy="60" r="46" fill="#F4A261">
    <animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite" />
  </circle>
</svg>`

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the frozen SVG Tidy page. The strip-metadata id/default and the
 * minifier are unchanged; a pasted SVG or an .svg file both stage through the
 * primary text field.
 */
export const meta = defineMeta({
  id: "svg-optimizer",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "svg",
  accepts: ["svg", "text"],
  fields: {
    text: F.text("SVG", SAMPLE_SVG, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".svg"],
      placeholder: "Paste SVG source, or drop an .svg file",
    }),
    stripMetadata: F.toggle("Strip editor metadata", true, {
      hint: "Comments, <metadata>, and editor-only attributes are removed.",
    }),
  },
  presets: [
    {
      slug: "svg-optimizer",
      name: "SVG Optimizer",
      description: "Minify SVG markup and remove editor metadata while keeping animation elements.",
      category: "design",
      alsoIn: ["developer"],
      keywords: ["svg optimizer", "minify svg", "compress svg", "clean svg"],
      copy: {
        example: "48 KB exported SVG → 31 KB with comments and editor data removed",
        howTo: [
          "Paste the SVG source or drop an .svg file",
          "Keep Strip editor metadata on unless you need the original document",
          "Copy the compact SVG or download the result",
        ],
        faq: [
          {
            q: "Will animations survive?",
            a: "Yes. The pass only removes comments, editor namespaces, metadata and redundant tag whitespace; <animate> and <animateTransform> elements stay.",
          },
          {
            q: "Does it change the drawing?",
            a: "No. Attributes and path data are preserved. The only visual risk is an editor-specific element that the original viewer already needed.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    stripMetadata: booleanOption(
      options["stripMetadata"] ?? options["removeMetadata"],
      true,
    ),
  }),
})
