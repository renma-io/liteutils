import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const { calories, protein, carbs, fat } = values
    if (!Number.isFinite(calories) || calories <= 0) {
      return invalid("Check the calories.", "Calories must be greater than zero.")
    }
    if (
      ![protein, carbs, fat].every(
        (value) => Number.isFinite(value) && value >= 0 && value <= 100,
      )
    ) {
      return invalid("Check the split.", "Each macro percentage must be between 0 and 100.")
    }
    const total = protein + carbs + fat
    if (Math.abs(total - 100) > 0.01) {
      return invalid(
        "Check the split.",
        `Protein, carbs, and fat must add up to 100%. They add up to ${decimal(total, 1)}%.`,
      )
    }

    const grams = (percent: number, kcalPerGram: number): number =>
      Math.round((calories * percent) / 100 / kcalPerGram)
    const proteinGrams = grams(protein, 4)
    const carbGrams = grams(carbs, 4)
    const fatGrams = grams(fat, 9)
    const split = `${decimal(protein, 1)}% / ${decimal(carbs, 1)}% / ${decimal(fat, 1)}%`

    return {
      primaryText: `${proteinGrams} g protein / ${carbGrams} g carbs / ${fatGrams} g fat`,
      blocks: [
        B.metric("Daily macros", `${proteinGrams} / ${carbGrams} / ${fatGrams} g`, {
          caption: `${whole(calories)} kcal · ${split}`,
        }),
        B.stats([
          [
            "Protein",
            `${proteinGrams} g`,
            { caption: `${decimal(protein, 1)}% · ${whole((calories * protein) / 100)} kcal` },
          ],
          [
            "Carbs",
            `${carbGrams} g`,
            { caption: `${decimal(carbs, 1)}% · ${whole((calories * carbs) / 100)} kcal` },
          ],
          [
            "Fat",
            `${fatGrams} g`,
            { caption: `${decimal(fat, 1)}% · ${whole((calories * fat) / 100)} kcal` },
          ],
        ]),
        B.notice(
          "info",
          "A planning estimate, not medical or dietetic advice.",
          "Grams are rounded. Protein and carbs supply 4 kcal/g; fat supplies 9 kcal/g. Adjust the split to your training, preferences and clinician's advice.",
        ),
      ],
    }
  },
})
