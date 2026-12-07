import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "title-workshop",
  name: "Title Workshop",
  description: "Turn a rough phrase into a title-case heading, a URL slug and a quick word count.",
  category: "text",
  keywords: ["title case and slug", "make a headline", "url slug generator"],
  steps: [
    { tool: "case-converter", values: { mode: "title" } },
    { tool: "slug-generator", values: { separator: "-" } },
    { tool: "word-count", values: { wpm: 200 } },
  ],
  output: { naming: "{name}.txt" },
  copy: {
    howTo: [
      "Paste a working title or a sentence",
      "The chain title-cases it, builds a slug and counts the result",
      "Copy whichever step you need from the run",
    ],
    faq: [
      {
        q: "Can I keep the title instead of the slug?",
        a: "Yes. The run page shows every step's result, so copy the title-case block, or customize the recipe and stop after that step.",
      },
      {
        q: "Why does the word count use the slug?",
        a: "The last step counts the text the chain just produced. That makes the count a quick check on the final slug.",
      },
    ],
  },
})
