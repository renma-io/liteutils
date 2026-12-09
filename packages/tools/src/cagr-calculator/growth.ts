/**
 * Compound annual growth and doubling-time helpers.
 *
 * The rule of 72 is only an estimate, so both values are returned side by side
 * and the exact answer is kept beside the shortcut.
 */

export interface CagrSummary {
  readonly cagr: number
  readonly ratio: number
  readonly totalGrowth: number
  readonly multiple: number
  readonly ruleOf72Years: number | null
  readonly exactDoublingYears: number | null
  readonly yearly: ReadonlyArray<{ readonly year: number; readonly value: number }>
}

export interface DoublingSummary {
  readonly ruleYears: number
  readonly exactYears: number
  readonly difference: number
  readonly nearest: ReadonlyArray<{
    readonly rate: number
    readonly ruleYears: number
    readonly exactYears: number
  }>
}

const finite = (value: number, label: string): number => {
  if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number.`)
  return value
}

export const cagrSummary = (start: number, end: number, years: number): CagrSummary => {
  finite(start, "The starting value")
  finite(end, "The ending value")
  finite(years, "The number of years")
  if (start <= 0) throw new Error("The starting value must be greater than zero.")
  if (end <= 0) throw new Error("The ending value must be greater than zero.")
  if (years <= 0) throw new Error("Use a period longer than zero years.")
  const ratio = end / start
  if (!Number.isFinite(ratio)) throw new Error("Those values are too far apart to compare.")
  const cagr = ratio ** (1 / years) - 1
  if (!Number.isFinite(cagr)) throw new Error("The growth rate could not be calculated.")
  const ruleOf72Years = cagr > 0 ? 72 / (cagr * 100) : null
  const exactDoublingYears = cagr > 0 ? Math.log(2) / Math.log(1 + cagr) : null
  const steps = Math.max(1, Math.min(20, Math.ceil(years)))
  const yearly = Array.from({ length: steps }, (_, index) => {
    const year = ((index + 1) * years) / steps
    return { year, value: start * (1 + cagr) ** year }
  })
  return {
    cagr,
    ratio,
    totalGrowth: ratio - 1,
    multiple: ratio,
    ruleOf72Years,
    exactDoublingYears,
    yearly,
  }
}

export const doublingSummary = (rate: number): DoublingSummary => {
  finite(rate, "The annual rate")
  if (rate <= 0) throw new Error("A rate of zero or less never doubles the value.")
  if (rate > 1000) throw new Error("Use an annual rate of at most 1000%.")
  const ruleYears = 72 / rate
  const exactYears = Math.log(2) / Math.log(1 + rate / 100)
  if (!Number.isFinite(exactYears)) throw new Error("That rate cannot be used for doubling.")
  const nearest = [-2, -1, 0, 1, 2]
    .map((offset) => rate + offset)
    .filter((candidate) => candidate > 0 && candidate <= 1000)
    .map((candidate) => ({
      rate: candidate,
      ruleYears: 72 / candidate,
      exactYears: Math.log(2) / Math.log(1 + candidate / 100),
    }))
  return { ruleYears, exactYears, difference: exactYears - ruleYears, nearest }
}
