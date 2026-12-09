import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const DISTANCES = [25, 50, 100, 200, 300, 500] as const
const MPG_TO_L100 = 235.214583

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const imperial = values.units === "imperial"
      const distance = imperial ? values.distanceMi : values.distanceKm
      const efficiency = imperial ? values.mpg : values.consumption
      const price = imperial ? values.pricePerGal : values.pricePerL
      for (const [label, value] of [
        ["Distance", distance],
        ["Fuel economy", efficiency],
        ["Fuel price", price],
      ] as const) {
        if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
      }
      if (efficiency <= 0) throw new Error("Fuel economy must be greater than zero.")
      const trip = values.roundTrip ? distance * 2 : distance
      const fuel = imperial ? trip / efficiency : (trip * efficiency) / 100
      const cost = fuel * price
      if (![trip, fuel, cost].every(Number.isFinite)) {
        throw new Error("Those trip figures are too large to calculate.")
      }
      const money = (value: number): string => fmt.currency(value, values.currency)
      const unit = imperial ? "mi" : "km"
      const fuelUnit = imperial ? "gal" : "L"
      const efficiencyText = imperial
        ? `${fmt.number(efficiency, 2)} mpg`
        : `${fmt.number(efficiency, 2)} L/100 km`
      const equivalent = imperial
        ? `${fmt.number(MPG_TO_L100 / efficiency, 2)} L/100 km`
        : `${fmt.number(MPG_TO_L100 / efficiency, 2)} mpg`
      return {
        primaryText: money(cost),
        blocks: [
          B.metric("Fuel cost", money(cost), {
            caption: `${fmt.number(fuel, 3)} ${fuelUnit} over ${fmt.number(trip, 0)} ${unit}`,
          }),
          B.stats([
            ["Fuel used", `${fmt.number(fuel, 3)} ${fuelUnit}`],
            ["Distance", `${fmt.number(trip, 0)} ${unit}`],
            ["Cost per unit", `${money(trip === 0 ? 0 : cost / trip)}/${unit}`],
            ["Fuel economy", efficiencyText],
            ["Equivalent", equivalent],
            ["Price", `${money(price)}/${fuelUnit}`],
          ]),
          B.table(
            [
              { label: `Distance (${unit})`, align: "end" },
              { label: `Fuel (${fuelUnit})`, align: "end" },
              { label: "Cost", align: "end" },
            ],
            DISTANCES.map((leg) => {
              const scenarioDistance = values.roundTrip ? leg * 2 : leg
              const scenarioFuel = imperial
                ? scenarioDistance / efficiency
                : (scenarioDistance * efficiency) / 100
              return [fmt.number(leg, 0), fmt.number(scenarioFuel, 3), money(scenarioFuel * price)]
            }),
            { title: "The same trip at different distances", csvName: "fuel-costs.csv" },
          ),
          B.notice(
            "info",
            "A planning estimate.",
            "The rated economy is measured under standard conditions. Real traffic, speed, weather and load usually move the number, so keep a little headroom.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the trip figures.",
            cause instanceof Error ? cause.message : "The fuel cost could not be calculated.",
          ),
        ],
      }
    }
  },
})
