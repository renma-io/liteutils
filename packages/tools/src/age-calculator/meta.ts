import { F, defineMeta } from "@liteutils/toolkit"

const textOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined || value.trim().length === 0) return fallback
  return value.trim()
}

export const meta = defineMeta({
  id: "age-calculator",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  fields: {
    birthDate: F.text("Birth date", "1990-04-12", {
      placeholder: "YYYY-MM-DD",
      hint: "The date of birth, written as a real calendar date.",
    }),
    asOf: F.text("As of", "", {
      placeholder: "YYYY-MM-DD",
      hint: "Leave blank to use today.",
    }),
  },
  presets: [
    {
      slug: "age-calculator",
      name: "Age Calculator",
      description:
        "Find an exact age in years, months and days, with total days and a next-birthday countdown.",
      category: "utilities",
      alsoIn: ["health"],
      keywords: [
        "age calculator",
        "birthday calculator",
        "age in days",
        "date of birth",
        "next birthday",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "Born 1990-04-12, as of 2026-12-04 → 36y 7m 22d",
        howTo: [
          "Enter the birth date as YYYY-MM-DD",
          "Leave As of blank for today, or enter another date",
          "Read the exact age, total days and next birthday",
        ],
        faq: [
          {
            q: "How is the age counted?",
            a: "It counts complete calendar years and months first, then the remaining days. Short months and leap days use the same clamped-date rule as the old calculator.",
          },
          {
            q: "Can I check an age on another date?",
            a: "Yes. Set As of to any date on or after the birth date. Leave it blank to use today's date in this browser.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    birthDate: textOption(options["birthDate"], "1990-04-12"),
    asOf: options["asOf"]?.trim() ?? "",
  }),
})
