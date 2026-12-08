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
    mode: F.choice(
      "Mode",
      "optimize",
      [
        ["optimize", "Optimize"],
        ["inspect", "Inspect"],
        ["view", "View"],
      ],
      { control: "select" },
    ),
    text: F.text("SVG", SAMPLE_SVG, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".svg"],
      placeholder: "Paste SVG source, or drop an .svg file",
    }),
    stripMetadata: F.toggle("Strip editor metadata", true, {
      visibleWhen: { field: "mode", is: ["optimize"] },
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
      locked: { mode: "optimize" },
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
    {
      slug: "svg-inspector",
      name: "SVG Inspector",
      description:
        "Read an SVG's size, viewBox, element counts and active-content risks without uploading it.",
      category: "design",
      keywords: [
        "svg inspector",
        "svg dimensions",
        "svg viewbox",
        "count svg elements",
        "svg check",
      ],
      locked: { mode: "inspect" },
      copy: {
        example: "logo.svg → 512 × 512, 47 elements, 18 paths, no scripts",
        howTo: [
          "Paste the SVG source or drop an .svg file",
          "Read the size, viewBox and element counts",
          "Check the active-content warning before using a third-party file",
        ],
        faq: [
          {
            q: "What does active content mean?",
            a: "Scripts, foreignObject blocks and event attributes such as onclick can run code when an SVG is embedded in a page. This inspector lists them so you can remove them before sharing the file.",
          },
          {
            q: "Does inspecting change the file?",
            a: "No. The source is read in this tab and never rewritten. Use SVG Optimizer when you want a compact copy.",
          },
        ],
      },
    },
    {
      slug: "svg-tools",
      name: "SVG Viewer",
      description:
        "Preview an SVG at a readable size and see its dimensions, viewBox and element count.",
      category: "design",
      keywords: ["svg viewer", "view svg", "preview svg", "open svg", "svg preview"],
      locked: { mode: "view" },
      copy: {
        example: "paste an icon → a live preview beside its dimensions",
        howTo: [
          "Paste the SVG source or drop an .svg file",
          "Look at the preview and the size details",
          "Copy the source or use SVG to PNG when you need a raster image",
        ],
        faq: [
          {
            q: "Why does the preview look different from my editor?",
            a: "The browser renders the SVG with its own font and filter support. External images, fonts and stylesheets are not fetched, so a file that depends on network resources may look incomplete.",
          },
          {
            q: "Can I download the preview?",
            a: "The viewer shows the source; use the SVG to PNG page for a raster download or the SVG Optimizer page for a cleaned-up SVG file.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode:
      options["mode"] === "inspect" || options["mode"] === "view" ? options["mode"] : "optimize",
    stripMetadata: booleanOption(options["stripMetadata"] ?? options["removeMetadata"], true),
  }),
})
