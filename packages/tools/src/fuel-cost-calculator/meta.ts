import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "fuel-cost-calculator",
  kind: "compute",
  layout: "form",
  icon: "droplet",
  output: "text",
  fields: {
    units: F.choice("Units", "imperial", [
      ["imperial", "Miles and gallons"],
      ["metric", "Kilometres and litres"],
    ]),
    distanceMi: F.number("Distance", 200, {
      min: 0,
      max: 1_000_000,
      step: 1,
      unit: "mi",
      visibleWhen: { field: "units", is: ["imperial"] },
    }),
    mpg: F.number("Fuel economy", 30, {
      min: 0.1,
      max: 1000,
      step: 0.1,
      unit: "mpg",
      visibleWhen: { field: "units", is: ["imperial"] },
    }),
    pricePerGal: F.number("Fuel price", 3.5, {
      min: 0,
      max: 100,
      step: 0.001,
      hint: "Price for one US gallon.",
      visibleWhen: { field: "units", is: ["imperial"] },
    }),
    distanceKm: F.number("Distance", 300, {
      min: 0,
      max: 1_000_000,
      step: 1,
      unit: "km",
      visibleWhen: { field: "units", is: ["metric"] },
    }),
    consumption: F.number("Consumption", 8, {
      min: 0.1,
      max: 100,
      step: 0.1,
      unit: "L/100 km",
      visibleWhen: { field: "units", is: ["metric"] },
    }),
    pricePerL: F.number("Fuel price", 1.5, {
      min: 0,
      max: 100,
      step: 0.001,
      hint: "Price for one litre.",
      visibleWhen: { field: "units", is: ["metric"] },
    }),
    roundTrip: F.toggle("Round trip", false, {
      hint: "Double the distance before calculating fuel and cost.",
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
      slug: "fuel-cost-calculator",
      name: "Fuel Cost Calculator",
      description:
        "Turn distance, fuel economy and the pump price into the fuel used and the cost of a one-way or round trip.",
      category: "utilities",
      keywords: [
        "fuel cost calculator",
        "trip fuel calculator",
        "gas cost",
        "mpg cost",
        "petrol cost",
      ],
      copy: {
        example: "200 miles at 30 mpg with $3.50 a gallon → 6.667 gallons and $23.33",
        howTo: [
          "Choose miles and gallons or kilometres and litres",
          "Enter the distance, fuel economy and pump price",
          "Turn on Round trip if the return leg uses the same route",
        ],
        faq: [
          {
            q: "Which gallon does mpg use?",
            a: "This page uses the US gallon, about 3.785 litres. A UK imperial gallon is larger, so a UK mpg figure will not match the same distance.",
          },
          {
            q: "Is the real fuel use usually higher?",
            a: "Often. Cold starts, traffic, air conditioning, hills and a full load can all use more than the rated figure. Treat the result as a planning estimate.",
          },
          {
            q: "How is L/100 km different from mpg?",
            a: "L/100 km measures fuel for a fixed distance, so a lower number is better. MPG measures distance for a fixed amount of fuel, so a higher number is better.",
          },
        ],
      },
    },
  ],
})
