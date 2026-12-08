import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<catalog>
  <book id="1"><title>Local First</title><author>Ada Lovelace</author></book>
  <book id="2"><title>Browser Notes</title><author>Grace Hopper</author></book>
</catalog>`

/**
 * One tokenizer, validator and formatter. The XML Formatter page keeps the
 * mode selector so minifying is available; XML Validator locks the checking
 * mode and leaves the formatting controls hidden.
 */
export const meta = defineMeta({
  id: "xml-formatter",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "xml",
  accepts: ["text"],
  fields: {
    mode: F.choice(
      "Mode",
      "format",
      [
        ["format", "Format"],
        ["minify", "Minify"],
        ["validate", "Validate"],
      ],
      { control: "select" },
    ),
    text: F.text("XML", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".xml", ".xsd", ".xsl", ".svg", ".txt"],
      placeholder: "Paste XML, or drop an .xml file",
    }),
    indent: F.choice(
      "Indent",
      "2",
      [
        ["2", "2 spaces"],
        ["4", "4 spaces"],
        ["tab", "Tab"],
      ],
      {
        control: "segmented",
        visibleWhen: { field: "mode", is: ["format"] },
      },
    ),
    keepComments: F.toggle("Keep comments", true, {
      visibleWhen: { field: "mode", is: ["format", "minify"] },
      hint: "When off, comments are removed from the output; validation still counts them.",
    }),
  },
  presets: [
    {
      slug: "xml-formatter",
      name: "XML Formatter",
      description:
        "Indent or minify XML while checking tag nesting, attributes and the single-root rule before it changes the text.",
      category: "developer",
      keywords: [
        "xml formatter",
        "format xml",
        "xml beautifier",
        "xml minifier",
        "pretty print xml",
      ],
      defaults: { mode: "format", text: SAMPLE, indent: "2", keepComments: true },
      copy: {
        example: "<root><item/></root> → an indented tree with one element per line",
        howTo: [
          "Paste XML or drop an .xml file",
          "Choose Format or Minify and set the indentation",
          "Copy the result; invalid nesting is reported instead of rewritten",
        ],
        faq: [
          {
            q: "Does formatting change the XML content?",
            a: "Whitespace-only text between elements is replaced with indentation, and comments can be removed on request. Text inside mixed content is kept exactly as written, so a sentence with inline tags is not split or joined. The formatter never changes tag names, attribute values or entity references.",
          },
          {
            q: "What does well-formed mean here?",
            a: "The checker verifies the single-root rule, matching start and end tags, quoted and unique attributes, comment and CDATA terminators, the DOCTYPE position and bare ampersands. It is not a DTD or XSD schema validator, so it does not check that element names or attribute combinations are allowed by a particular vocabulary.",
          },
        ],
      },
    },
    {
      slug: "xml-validator",
      name: "XML Validator",
      description:
        "Check XML well-formedness locally and list every nesting, attribute or entity error with a line and column.",
      category: "developer",
      keywords: [
        "xml validator",
        "validate xml",
        "xml syntax checker",
        "xml well formed",
        "xml error checker",
      ],
      locked: { mode: "validate" },
      defaults: { text: SAMPLE },
      copy: {
        example: "<root><item></root> → a mismatch at line 1 with the expected close tag",
        howTo: [
          "Paste the XML to check",
          "Read the summary and every issue with its line and column",
          "Fix the source and validate again",
        ],
        faq: [
          {
            q: "Is this a schema validator?",
            a: "No. It checks XML well-formedness: one root, matched tags, legal names, quoted and unique attributes, comments, CDATA and entity syntax. It does not know your XSD, DTD or business rules, so a well-formed document can still be invalid for a particular vocabulary.",
          },
          {
            q: "Why is an unknown entity accepted?",
            a: "XML allows a DTD to declare custom entities, and this checker does not load external DTDs. An entity such as &company; is syntactically valid here even when your schema will eventually reject it. Numeric character references are checked for a valid Unicode code point.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => ({
    mode:
      options["mode"] === "validate" || legacySlug === "xml-validator"
        ? "validate"
        : options["mode"] === "minify"
          ? "minify"
          : "format",
    text: options["text"] !== undefined && options["text"].length > 0 ? options["text"] : SAMPLE,
    indent: options["indent"] === "4" || options["indent"] === "tab" ? options["indent"] : "2",
    keepComments: options["keepComments"] !== "false" && options["keepComments"] !== "off",
  }),
})
