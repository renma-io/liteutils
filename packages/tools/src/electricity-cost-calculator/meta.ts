import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "electricity-cost-calculator",
  kind: "compute",
  layout: "form",
  icon: "flame",
  output: "text",
  fields: {
    watts: F.number("Power", 1000, {
      min: 0,
      max: 1_000_000,
      step: 1,
      unit: "W",
      hint: "The device's rated or measured power draw.",
    }),
    quantity: F.number("How many devices", 1, { min: 1, max: 1000, step: 1 }),
    hoursPerDay: F.number("Hours a day", 1, {
      min: 0,
      max: 24,
      step: 0.1,
      unit: "h",
    }),
    days: F.number("Days", 30, { min: 0, max: 366, step: 1, unit: "days" }),
    rate: F.number("Electricity rate", 0.15, {
      min: 0,
      max: 10,
      step: 0.001,
      hint: "Price for one kilowatt-hour (kWh).",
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
      slug: "electricity-cost-calculator",
      name: "Electricity Cost Calculator",
      description:
        "Turn a device's watts and hours into kilowatt-hours and the cost of running it for a day, month or year.",
      category: "utilities",
      keywords: [
        "electricity cost calculator",
        "kwh calculator",
        "appliance running cost",
        "energy cost",
        "power cost",
      ],
      copy: {
        example: "1,000 W for 1 hour a day for 30 days at $0.15/kWh → 30 kWh and $4.50",
        howTo: [
          "Enter the device's power in watts and how many devices share the load",
          "Set the hours a day, the number of days and your kWh rate",
          "Read the total cost first, then the daily and yearly estimates",
        ],
        faq: [
          {
            q: "What is a kilowatt-hour?",
            a: "One kilowatt-hour is 1,000 watts used for one hour. A 1,000 W heater running for one hour uses 1 kWh; a 100 W bulb takes ten hours to use the same energy.",
          },
          {
            q: "Does the rated wattage match real use?",
            a: "Not always. A device may draw less than its label, cycle on and off, or use a standby load. Treat the result as an estimate and use a plug-in meter for an exact bill.",
          },
          {
            q: "Why is the yearly figure larger than twelve months?",
            a: "The yearly estimate multiplies the daily cost by 365, not by 12 months of 30 days. Use the days field for an exact billing period.",
          },
        ],
      },
    },
  ],
})
