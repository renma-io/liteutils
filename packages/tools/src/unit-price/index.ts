import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type UnitKey = "g" | "kg" | "ml" | "l" | "piece"

interface UnitDefinition {
  readonly group: "mass" | "volume" | "count"
  readonly factor: number
  readonly baseUnit: string
  readonly comparisonUnit: string
  readonly comparisonFactor: number
  readonly largeUnit: string
  readonly largeFactor: number
}

const UNITS: Readonly<Record<UnitKey, UnitDefinition>> = {
  g: {
    group: "mass",
    factor: 1,
    baseUnit: "g",
    comparisonUnit: "100 g",
    comparisonFactor: 100,
    largeUnit: "kg",
    largeFactor: 1000,
  },
  kg: {
    group: "mass",
    factor: 1000,
    baseUnit: "g",
    comparisonUnit: "100 g",
    comparisonFactor: 100,
    largeUnit: "kg",
    largeFactor: 1000,
  },
  ml: {
    group: "volume",
    factor: 1,
    baseUnit: "ml",
    comparisonUnit: "100 ml",
    comparisonFactor: 100,
    largeUnit: "L",
    largeFactor: 1000,
  },
  l: {
    group: "volume",
    factor: 1000,
    baseUnit: "ml",
    comparisonUnit: "100 ml",
    comparisonFactor: 100,
    largeUnit: "L",
    largeFactor: 1000,
  },
  piece: {
    group: "count",
    factor: 1,
    baseUnit: "piece",
    comparisonUnit: "piece",
    comparisonFactor: 1,
    largeUnit: "piece",
    largeFactor: 1,
  },
}

const fixed = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

const moneyPrecise = (value: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(value)

const priceLine = (per: number, unit: UnitDefinition): string => {
  if (unit.group === "count") return `${fmt.currency(per, "USD")} per piece`
  const comparison = per * unit.comparisonFactor
  const large = per * unit.largeFactor
  return `${moneyPrecise(per)} per ${unit.baseUnit} · ${fmt.currency(comparison, "USD")} per ${unit.comparisonUnit} · ${fmt.currency(large, "USD")} per ${unit.largeUnit}`
}

const error = (title: string, body: string) => ({
  blocks: [B.notice("error" as const, title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.priceA) || values.priceA <= 0) {
      return error("Check item A's price.", "Item A price must be above zero.")
    }
    if (!Number.isFinite(values.sizeA) || values.sizeA <= 0) {
      return error("Check item A's size.", "Item A size must be above zero.")
    }
    if (!Number.isFinite(values.priceB) || values.priceB <= 0) {
      return error("Check item B's price.", "Item B price must be above zero.")
    }
    if (!Number.isFinite(values.sizeB) || values.sizeB <= 0) {
      return error("Check item B's size.", "Item B size must be above zero.")
    }

    const unitA = UNITS[values.unitA]
    const unitB = UNITS[values.unitB]
    if (unitA.group !== unitB.group) {
      return error(
        "Check the units.",
        "Choose compatible units: grams with kilograms, or millilitres with litres.",
      )
    }

    const baseA = values.sizeA * unitA.factor
    const baseB = values.sizeB * unitB.factor
    const perA = values.priceA / baseA
    const perB = values.priceB / baseB
    const difference = Math.abs(perA - perB)
    const cheaper = perA < perB ? "Item A" : perB < perA ? "Item B" : "Neither"
    const savingPercent = (difference / Math.max(perA, perB)) * 100
    const equal = difference < 0.0000001
    const answer = equal
      ? `Both items cost the same per ${unitA.baseUnit}.`
      : `${cheaper} is better value: ${fixed(savingPercent, 1)}% cheaper per ${unitA.baseUnit}.`

    return {
      primaryText: answer,
      blocks: [
        B.metric("Better value", cheaper, {
          caption: equal
            ? `Same price per ${unitA.baseUnit}`
            : `${fixed(savingPercent, 1)}% cheaper per ${unitA.baseUnit}`,
          tone: equal ? "neutral" : "good",
        }),
        B.table(
          [
            { label: "Item" },
            { label: "Price", align: "end" },
            { label: "Size", align: "end" },
            { label: "Unit price" },
          ],
          [
            [
              "Item A",
              fmt.currency(values.priceA, "USD"),
              `${fmt.number(values.sizeA, 2)} ${values.unitA}`,
              priceLine(perA, unitA),
            ],
            [
              "Item B",
              fmt.currency(values.priceB, "USD"),
              `${fmt.number(values.sizeB, 2)} ${values.unitB}`,
              priceLine(perB, unitB),
            ],
          ],
          { title: "Package comparison" },
        ),
        B.stats([
          ["Cheaper item", cheaper],
          ["Saving", equal ? "None" : `${fixed(savingPercent, 1)}% per ${unitA.baseUnit}`],
          ["Difference", `${moneyPrecise(difference)} per ${unitA.baseUnit}`],
        ]),
        B.notice(
          "info",
          "Prices exclude tax.",
          "Compatible units are normalised before comparing. Add tax or delivery to both prices for the shelf-edge cost.",
        ),
      ],
    }
  },
})
