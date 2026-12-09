/**
 * Mean, median and weighted-mean helpers.
 *
 * Every function checks its own input so `compute` can turn a bad case into a
 * notice instead of letting `NaN` or `Infinity` reach a result block.
 */

export interface SimpleSummary {
  readonly count: number
  readonly sum: number
  readonly mean: number
  readonly median: number
  readonly modes: ReadonlyArray<number>
  readonly min: number
  readonly max: number
}

export interface WeightedRow {
  readonly value: number
  readonly weight: number
  readonly share: number
}

export interface WeightedSummary {
  readonly totalWeight: number
  readonly weightedSum: number
  readonly mean: number
  readonly rows: ReadonlyArray<WeightedRow>
}

const finite = (value: number, label: string): number => {
  if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number.`)
  return value
}

export const summarize = (raw: ReadonlyArray<number>): SimpleSummary => {
  if (raw.length === 0) throw new Error("Add at least one value.")
  const values = raw.map((value) => finite(value, "Every value"))
  let sum = 0
  for (const value of values) {
    sum += value
    if (!Number.isFinite(sum))
      throw new Error("The values are too large to add without losing precision.")
  }
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  const median =
    sorted.length % 2 === 0
      ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
      : (sorted[middle] ?? 0)
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  const highest = Math.max(...counts.values())
  const modes =
    highest > 1
      ? [...counts.entries()]
          .filter(([, count]) => count === highest)
          .map(([value]) => value)
          .sort((left, right) => left - right)
      : []
  return {
    count: values.length,
    sum,
    mean: sum / values.length,
    median,
    modes,
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
  }
}

export const summarizeWeighted = (
  rows: ReadonlyArray<{ readonly value: number; readonly weight: number }>,
): WeightedSummary => {
  if (rows.length === 0) throw new Error("Add at least one value and weight.")
  let totalWeight = 0
  let weightedSum = 0
  for (const row of rows) {
    finite(row.value, "Every value")
    finite(row.weight, "Every weight")
    if (row.weight < 0) throw new Error("Weights cannot be negative.")
    totalWeight += row.weight
    weightedSum += row.value * row.weight
    if (!Number.isFinite(totalWeight) || !Number.isFinite(weightedSum)) {
      throw new Error("The values are too large to combine without losing precision.")
    }
  }
  if (totalWeight === 0) throw new Error("At least one weight must be greater than zero.")
  return {
    totalWeight,
    weightedSum,
    mean: weightedSum / totalWeight,
    rows: rows.map((row) => ({
      value: row.value,
      weight: row.weight,
      share: row.weight / totalWeight,
    })),
  }
}
