import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/, "")

const GAS_MARKS = [
  [140, 1],
  [150, 2],
  [160, 3],
  [170, 4],
  [180, 4],
  [190, 5],
  [200, 6],
  [210, 7],
  [220, 7],
  [230, 8],
  [240, 9],
] as const

const nearestGas = (celsius: number): number => {
  let mark = 0.25
  for (const [temperature, value] of GAS_MARKS) {
    if (celsius >= temperature) mark = value
  }
  return mark
}

export default defineCompute(meta, {
  compute: (values) => {
    const celsius = values.unit === "f" ? ((values.temperature - 32) * 5) / 9 : values.temperature
    if (celsius < -273.15) {
      return {
        blocks: [
          B.notice(
            "error",
            "That is below absolute zero.",
            "Enter a temperature at or above -273.15 °C (-459.67 °F).",
          ),
        ],
      }
    }
    const fahrenheit = (celsius * 9) / 5 + 32
    const gas = nearestGas(celsius)
    const fan = celsius - 20
    const text = [
      `${trim(celsius, 0)} °C`,
      `${trim(fahrenheit, 0)} °F`,
      `Gas mark ${gas}`,
      `${trim(fan, 0)} °C fan`,
      "",
      "Fan ovens usually run hotter; subtract about 20 °C or check your manual.",
    ].join("\n")

    return {
      primaryText: text,
      blocks: [
        B.metric("Temperature", `${trim(celsius, 0)} °C`, {
          caption: `${trim(fahrenheit, 0)} °F · Gas mark ${gas} · ${trim(fan, 0)} °C fan`,
        }),
        B.stats([
          ["Fahrenheit", `${trim(fahrenheit, 0)} °F`],
          ["Gas mark", String(gas)],
          ["Fan oven", `${trim(fan, 0)} °C`],
        ]),
        B.notice(
          "info",
          "Fan ovens usually run hotter.",
          "Subtract about 20 °C from the conventional setting or check your oven manual.",
        ),
      ],
    }
  },
})
