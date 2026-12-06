import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "temperature-converter",
  kind: "compute",
  layout: "form",
  icon: "flame",
  output: "text",
  fields: {
    temperature: F.number("Temperature", 180, {
      min: -500,
      max: 1000,
      step: 1,
      unit: "°C / °F",
      hint: "Enter the temperature in the unit chosen below.",
    }),
    unit: F.choice("Unit", "c", [
      ["c", "Celsius"],
      ["f", "Fahrenheit"],
    ]),
  },
  presets: [
    {
      slug: "temperature-converter",
      name: "Temperature Converter",
      description:
        "Convert oven temperatures between Celsius, Fahrenheit, gas marks and fan oven settings.",
      category: "utilities",
      alsoIn: ["kitchen"],
      keywords: [
        "temperature converter",
        "oven temperature",
        "celsius to fahrenheit",
        "gas mark",
        "fan oven",
      ],
      legacySlugs: ["oven-temperature-converter"],
      copy: {
        example: "180 °C → 356 °F, gas mark 4, 160 °C fan",
        howTo: [
          "Enter the oven temperature",
          "Choose whether it is written in Celsius or Fahrenheit",
          "Read the gas mark and the fan oven equivalent",
        ],
        faq: [
          {
            q: "How is the gas mark chosen?",
            a: "It uses the nearest standard gas mark at or below the temperature, from gas 1 at 140 °C to gas 9 at 240 °C.",
          },
          {
            q: "Why is the fan temperature lower?",
            a: "Fan ovens move heat more evenly, so recipes usually subtract about 20 °C from the conventional setting. Check your oven manual for its own guidance.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    temperature: numberOption(options["temperature"], 180),
    unit: options["unit"] === "f" ? "f" : "c",
  }),
})
