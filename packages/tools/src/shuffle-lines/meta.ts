import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "alpha\nbeta\ngamma\ndelta\nepsilon"

/**
 * Shuffling is deliberately nondeterministic: every recompute draws a fresh
 * order with the crypto-backed random source, so the page is never prerendered
 * and the result is not stable in a URL. Blank lines can stay pinned when the
 * list uses them as separators.
 */
export const meta = defineMeta({
  id: "shuffle-lines",
  kind: "compute",
  layout: "split-text",
  icon: "shuffle",
  nondeterministic: true,
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Lines", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One line per row, or drop a .txt or .md file",
    }),
    keepBlankLines: F.toggle("Keep blank lines in place", true, {
      hint: "Useful when blank lines separate sections; turn it off to shuffle every row.",
    }),
  },
  presets: [
    {
      slug: "shuffle-lines",
      name: "Shuffle Lines",
      description:
        "Randomly reorder lines on every run, with an option to keep blank lines where they are.",
      category: "text",
      alsoIn: [],
      keywords: ["shuffle lines", "randomize lines", "random order", "mix lines", "shuffle list"],
      defaults: { keepBlankLines: true },
      copy: {
        example: "alpha, beta, gamma → gamma, alpha, beta (a new order each run)",
        howTo: [
          "Paste one item per row, or drop a .txt or .md file",
          "Leave blank lines pinned when they separate sections",
          "Copy the new order, or change a field to shuffle again",
        ],
        faq: [
          {
            q: "Can I reproduce the same shuffle?",
            a: "No. Each recompute draws a fresh order from the browser's random source, which is the point of the page. Copy the output when you find an order you want to keep.",
          },
          {
            q: "What happens to blank lines?",
            a: "With Keep blank lines in place on, blank rows stay at their positions and only the non-empty lines move. Turn it off to shuffle every row, including the blanks.",
          },
          {
            q: "Is this a fair draw?",
            a: "Yes. The page uses a Fisher-Yates shuffle with the browser's cryptographic random source, so every order is equally likely. It is not a cryptographic commitment or a lottery draw, and the output is not auditable after the fact.",
          },
        ],
      },
    },
  ],
})
