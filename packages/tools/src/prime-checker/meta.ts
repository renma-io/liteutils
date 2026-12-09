import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "prime-checker",
  kind: "compute",
  layout: "form",
  icon: "hash",
  output: "text",
  fields: {
    n: F.number("Number", 97, {
      min: -1_000_000_000_000,
      max: 1_000_000_000_000,
      step: 1,
      hint: "A whole number up to one trillion. Negative numbers, zero and one are reported as not prime.",
    }),
  },
  presets: [
    {
      slug: "prime-checker",
      name: "Prime Number Checker",
      description:
        "Test whether a whole number up to one trillion is prime, with its smallest factor and factorisation when it is not.",
      category: "utilities",
      keywords: [
        "prime number checker",
        "is 97 prime",
        "prime test",
        "composite number",
        "factorisation",
      ],
      copy: {
        example: "97 is prime · 91 = 7 × 13 · 1 and negative numbers are not prime",
        howTo: [
          "Enter a whole number up to one trillion",
          "Read Prime or Not prime first",
          "Check the smallest factor and factorisation when the number is composite",
        ],
        faq: [
          {
            q: "Is 1 a prime number?",
            a: "No. A prime has exactly two positive divisors, 1 and itself. The number 1 has only one divisor, so it is neither prime nor composite.",
          },
          {
            q: "Why does the page stop at one trillion?",
            a: "The test divides by every candidate up to the square root, which is one million steps at the cap. A larger input could make the page feel stuck, so the cap turns it into a clear notice instead.",
          },
          {
            q: "Are negative numbers prime?",
            a: "No. Primality is defined for whole numbers greater than 1. A negative number is answered as Not prime rather than rejected, because the question is still clear.",
          },
        ],
      },
    },
  ],
})
