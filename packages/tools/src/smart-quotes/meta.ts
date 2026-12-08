import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "\u201cLemon tart\u201d \u2014 Ada\u2019s favourite\u2026"

/**
 * Straight-quote conversion for text that has to live in code, CSV or an old
 * email system. Quotes always change; dashes and the ellipsis are opt-in so a
 * typographic document can keep its punctuation when only the quotes matter.
 */
export const meta = defineMeta({
  id: "smart-quotes",
  kind: "compute",
  layout: "split-text",
  icon: "replace",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    dashes: F.toggle("Convert dashes too", false, {
      hint: "Turns en, em and minus signs into a plain hyphen.",
    }),
    ellipsis: F.toggle("Convert the ellipsis too", false, {
      hint: "Turns the single … character into three full stops.",
    }),
  },
  presets: [
    {
      slug: "smart-quotes",
      name: "Smart Quotes to Straight",
      description:
        "Turn curly quotes and apostrophes into straight ASCII quotes, with optional dash and ellipsis cleanup.",
      category: "text",
      alsoIn: [],
      keywords: [
        "smart quotes",
        "curly quotes to straight",
        "straighten quotes",
        "replace curly apostrophe",
        "ascii quotes",
      ],
      defaults: { dashes: false, ellipsis: false },
      copy: {
        example: '\u201cLemon tart\u201d and Ada\u2019s note \u2192 "Lemon tart" and Ada\'s note',
        howTo: [
          "Paste the text or drop a .txt or .md file",
          "Leave dashes and the ellipsis off when only the quotes should change",
          "Copy the straight-quoted text",
        ],
        faq: [
          {
            q: "Which quote characters change?",
            a: "Curly single and double quotes, low and high quotation marks, prime marks and the common apostrophe variants all become the straight ASCII ' or \" character.",
          },
          {
            q: "Will it change an apostrophe in a contraction?",
            a: "Yes. Ada\u2019s becomes Ada's, because the curly apostrophe is the same character as a closing single quote. That is usually what code, CSV and older systems need.",
          },
          {
            q: "Does it touch quotes inside code or URLs?",
            a: "It changes every matching punctuation character in the text. If a code sample must keep its typographic quotes, convert only the surrounding prose or turn the sample into a separate run.",
          },
        ],
      },
    },
  ],
})
