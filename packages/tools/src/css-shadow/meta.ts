import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18)"

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `css-shadow` page. The inventory grouped Border Radius
 * under this implementation, but the contracts are different, so the port was
 * split into two implementations; this one keeps the raw layer parser.
 */
export const meta = defineMeta({
  id: "css-shadow",
  kind: "compute",
  layout: "split-text",
  icon: "square",
  output: "css",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Shadow layers", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".css", ".txt"],
      placeholder: "Comma or newline separated box-shadow layers",
    }),
    inset: F.toggle("Inset every layer", false, {
      hint: "Layers that already say inset are left alone.",
    }),
  },
  presets: [
    {
      slug: "css-shadow",
      name: "Shadow Generator",
      description:
        "Turn layered box-shadow values into a clean CSS declaration and an inset variant without hand-editing.",
      category: "design",
      keywords: ["box shadow", "css shadow", "shadow generator", "inset shadow", "layered shadow"],
      legacySlugs: [],
      copy: {
        example: "0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18) → a two-layer box-shadow",
        howTo: [
          "Paste one or more box-shadow layers, separated by commas or newlines",
          "Turn on Inset to add inset to every layer",
          "Copy the declaration into your stylesheet",
        ],
        faq: [
          {
            q: "Does it support inset shadows?",
            a: "Yes. Turn on Inset every layer and each layer that does not already contain the word inset gets the prefix. The keyword none stays as none.",
          },
          {
            q: "Does it validate the shadow values?",
            a: "No. It normalises whitespace and joins the layers, then leaves the CSS grammar to the browser. An invalid layer will simply not paint in the preview.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    inset: asBoolean(options["inset"], false),
  }),
})
