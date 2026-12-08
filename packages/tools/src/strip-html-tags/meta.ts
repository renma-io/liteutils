import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "<h1>Field Notes</h1>",
  "<p>A <strong>small</strong> page with &amp; an entity.</p>",
  "<script>alert('hidden')</script>",
  "<ul><li>One</li><li>Two</li></ul>",
].join("\n")

/**
 * HTML to plain text without a DOM parser, so it runs during prerender and in
 * Node. Script and style bodies are removed before tags are stripped; entities
 * are decoded afterwards so a literal &lt;b&gt; stays text rather than becoming
 * a new tag.
 */
export const meta = defineMeta({
  id: "strip-html-tags",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("HTML", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".html", ".htm", ".txt", ".md"],
      placeholder: "Paste an HTML fragment or drop a .html, .txt or .md file",
    }),
    keepBreaks: F.toggle("Keep line breaks", true, {
      hint: "Turn block tags and <br> into newlines instead of running everything together.",
    }),
    decodeEntities: F.toggle("Decode entities", true, {
      hint: "Turns &amp;, &lt;, &#39; and named punctuation entities into characters.",
    }),
    dropScripts: F.toggle("Remove script and style contents", true, {
      hint: "Turn this off only when the code inside those tags is the text you want.",
    }),
    collapseSpaces: F.toggle("Collapse repeated spaces", true, {
      hint: "Runs of spaces and tabs on one line become one space.",
    }),
  },
  presets: [
    {
      slug: "strip-html-tags",
      name: "Strip HTML Tags",
      description:
        "Remove HTML tags and scripts, decode entities and leave readable plain text with optional line breaks.",
      category: "text",
      alsoIn: [],
      keywords: [
        "strip html tags",
        "remove html",
        "html to text",
        "html tag remover",
        "plain text from html",
      ],
      defaults: {
        keepBreaks: true,
        decodeEntities: true,
        dropScripts: true,
        collapseSpaces: true,
      },
      copy: {
        example: "<h1>Notes</h1><p>A &amp; B</p> → Notes, then A & B",
        howTo: [
          "Paste an HTML fragment or drop a .html, .txt or .md file",
          "Choose whether to keep line breaks, decode entities and remove scripts",
          "Copy the plain text",
        ],
        faq: [
          {
            q: "Does it render the page or run its scripts?",
            a: "No. It never creates a DOM, runs JavaScript, loads styles or fetches an image. Tags are read as text and removed; the visible words are what remains.",
          },
          {
            q: "What happens to script and style contents?",
            a: "They are removed before the tags are stripped, so the code inside does not leak into the text. Turn Remove script and style contents off only when that code is the part you want to read.",
          },
          {
            q: "Why did &amp; stay in the output?",
            a: "Decode entities is off, or the entity is not one of the supported named or numeric forms. Turn decoding on and check the spelling; an unknown entity is kept as written rather than guessed.",
          },
        ],
      },
    },
  ],
})
