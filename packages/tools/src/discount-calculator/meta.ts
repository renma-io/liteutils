import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "discount-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    price: F.number("List price", 120, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
    }),
    discount: F.number("Discount", 25, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
    tax: F.number("Tax after discount", 0, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
      hint: "Optional. Tax is applied to the sale price, not the list price.",
    }),
    currency: F.choice(
      "Currency",
      "USD",
      [
        ["USD", "US dollar"],
        ["EUR", "Euro"],
        ["GBP", "British pound"],
        ["INR", "Indian rupee"],
      ],
      { control: "select" },
    ),
  },
  presets: [
    {
      slug: "discount-calculator",
      name: "Discount Calculator",
      description:
        "Find the sale price, the amount saved and the final price after tax for any percent-off discount.",
      category: "utilities",
      keywords: [
        "discount calculator",
        "percent off",
        "sale price calculator",
        "discount and tax",
        "savings calculator",
      ],
      copy: {
        example: "$120 at 25% off → $90 sale price; with 10% tax the final price is $99",
        howTo: [
          "Enter the list price and the discount percentage",
          "Add a tax rate if tax is charged after the discount",
          "Read the final price first, then the sale price and savings",
        ],
        faq: [
          {
            q: "Is tax applied before or after the discount?",
            a: "This calculator applies tax after the discount, which is how most retail sales tax works. Enter 0 for the tax field if the price already includes tax.",
          },
          {
            q: "Can a discount be more than 100%?",
            a: "No. A discount above 100% would mean paying a negative amount, so the calculator returns a notice and keeps the last valid result.",
          },
          {
            q: "How is the amount saved calculated?",
            a: "Savings are the list price multiplied by the discount percentage. Tax does not change the saving because it is charged on the reduced price.",
          },
        ],
      },
    },
  ],
})
