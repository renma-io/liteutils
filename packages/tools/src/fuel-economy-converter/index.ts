import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type FuelUnit = "us-mpg" | "uk-mpg" | "l-100km" | "km-l"

const FUEL_LABELS: Readonly<Record<FuelUnit, string>> = {
  "us-mpg": "US mpg",
  "uk-mpg": "UK mpg",
  "l-100km": "L/100 km",
  "km-l": "km/L",
}

const trimZeros = (value: string): string =>
  value.includes(".") ? value.replace(/0+$/u, "").replace(/\.$/u, "") : value

/** Compact display without exponent noise for ordinary conversions. */
const display = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return String(value)
  const safe = Object.is(value, -0) ? 0 : value
  if (safe !== 0 && (Math.abs(safe) >= 1e12 || Math.abs(safe) < 1e-7)) {
    return trimZeros(safe.toExponential(6))
  }
  return trimZeros(safe.toFixed(digits))
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.value <= 0) {
      return {
        blocks: [
          B.notice("error", "Check the consumption.", "Consumption must be greater than zero."),
        ],
      }
    }

    let litresPer100: number
    switch (values.fromUnit) {
      case "us-mpg":
        litresPer100 = 235.214583 / values.value
        break
      case "uk-mpg":
        litresPer100 = 282.480936 / values.value
        break
      case "l-100km":
        litresPer100 = values.value
        break
      case "km-l":
        litresPer100 = 100 / values.value
        break
    }

    const usMpg = 235.214583 / litresPer100
    const ukMpg = 282.480936 / litresPer100
    const kmPerLitre = 100 / litresPer100

    const distance = Math.max(0, values.distance)
    const fuelPrice = Math.max(0, values.fuelPrice)
    const kilometres = values.distanceUnit === "mi" ? distance * 1.609344 : distance
    const litres = (litresPer100 / 100) * kilometres
    const pricePerLitre =
      values.priceUnit === "us-gallon"
        ? fuelPrice / 3.785411784
        : values.priceUnit === "uk-gallon"
          ? fuelPrice / 4.54609
          : fuelPrice

    const source = `${display(values.value)} ${FUEL_LABELS[values.fromUnit]}`
    const answer = `${display(litresPer100, 2)} L/100 km`
    const stats: Array<readonly [string, string]> = [
      ["US mpg", display(usMpg, 2)],
      ["UK mpg", display(ukMpg, 2)],
      ["km/L", display(kmPerLitre, 2)],
    ]
    if (kilometres > 0) {
      stats.push(["Trip fuel", `${display(litres, 2)} L for ${display(kilometres, 2)} km`])
      if (pricePerLitre > 0) {
        stats.push(["Trip cost", `${display(litres * pricePerLitre, 2)} in your price unit`])
      }
    }

    return {
      primaryText: `${source} = ${answer}`,
      blocks: [
        B.metric("L/100 km", display(litresPer100, 2), {
          caption: `${source} · ${display(kmPerLitre, 2)} km/L`,
        }),
        B.stats(stats),
        ...(kilometres === 0 && fuelPrice > 0
          ? [
              B.notice(
                "info",
                "Add a trip distance.",
                "A fuel price is set, but a distance is needed to estimate the trip cost.",
              ),
            ]
          : []),
      ],
    }
  },
})
