import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

interface AmortizationRow {
  readonly month: number
  readonly payment: number
  readonly interest: number
  readonly principal: number
  readonly balance: number
}

interface AmortizationPlan {
  readonly rows: ReadonlyArray<AmortizationRow>
  readonly interest: number
  readonly paid: number
  readonly balance: number
}

const amortize = (
  principal: number,
  monthlyRate: number,
  basePayment: number,
  extraPayment: number,
): AmortizationPlan => {
  let balance = principal
  let totalInterest = 0
  let totalPaid = 0
  const rows: Array<AmortizationRow> = []
  for (let month = 1; month <= 1200 && balance > 0.005; month += 1) {
    const interest = balance * monthlyRate
    const payment = Math.min(basePayment + extraPayment, balance + interest)
    const principalPart = payment - interest
    balance = Math.max(0, balance - principalPart)
    totalInterest += interest
    totalPaid += payment
    rows.push({ month, payment, interest, principal: principalPart, balance })
  }
  return { rows, interest: totalInterest, paid: totalPaid, balance }
}

const duration = (months: number): string => {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts: Array<string> = []
  if (years > 0) parts.push(`${years} ${years === 1 ? "year" : "years"}`)
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? "month" : "months"}`)
  return parts.length > 0 ? parts.join(" ") : "0 months"
}

const yearly = (
  rows: ReadonlyArray<AmortizationRow>,
): {
  readonly categories: ReadonlyArray<string>
  readonly values: ReadonlyArray<number>
} => {
  const categories: Array<string> = []
  const values: Array<number> = []
  for (const [index, row] of rows.entries()) {
    const isYearEnd = row.month % 12 === 0 || index === rows.length - 1
    if (!isYearEnd) continue
    categories.push(`Y${Math.ceil(row.month / 12)}`)
    values.push(row.balance)
  }
  return { categories, values }
}

const rowsTable = (rows: ReadonlyArray<AmortizationRow>) =>
  B.table(
    [
      { label: "Month", align: "end" },
      { label: "Payment", align: "end" },
      { label: "Interest", align: "end" },
      { label: "Principal", align: "end" },
      { label: "Balance", align: "end" },
    ],
    rows.map((row) => [
      String(row.month),
      fmt.currency(row.payment, "USD"),
      fmt.currency(row.interest, "USD"),
      fmt.currency(row.principal, "USD"),
      fmt.currency(row.balance, "USD"),
    ]),
    { title: `First ${rows.length} payments`, csvName: "amortization.csv" },
  )

export default defineCompute(meta, {
  compute: (values) => {
    const principal = values.principal
    const annualRate = values.annualRate
    const years = values.years
    const extraPayment = values.extraPayment
    const months = Math.round(years * 12)
    if (months < 1) {
      return {
        blocks: [B.notice("error", "Check the term.", "Enter a loan term of at least one month.")],
      }
    }
    if (months > 1200) {
      return {
        blocks: [B.notice("error", "Check the term.", "Keep the loan term at 100 years or less.")],
      }
    }
    const monthlyRate = annualRate / 100 / 12
    const monthlyPayment =
      monthlyRate === 0
        ? principal / months
        : (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -months)
    const plan = amortize(principal, monthlyRate, monthlyPayment, extraPayment)
    if (plan.balance > 0.01) {
      return {
        blocks: [
          B.notice(
            "error",
            "This loan does not pay off.",
            "Check the rate and term; the current payment never clears the balance.",
          ),
        ],
      }
    }
    const baseline = extraPayment > 0 ? amortize(principal, monthlyRate, monthlyPayment, 0) : plan
    const balanceSeries = yearly(plan.rows)
    const stats: Array<readonly [string, string]> = [
      ["Total interest", fmt.currency(plan.interest, "USD")],
      ["Total paid", fmt.currency(plan.paid, "USD")],
      ["Payoff", duration(plan.rows.length)],
    ]
    if (extraPayment > 0) {
      stats.push(
        ["Interest saved", fmt.currency(baseline.interest - plan.interest, "USD")],
        ["Paid off sooner", duration(baseline.rows.length - plan.rows.length)],
      )
    }

    return {
      primaryText: fmt.currency(monthlyPayment, "USD"),
      blocks: [
        B.metric("Monthly payment", fmt.currency(monthlyPayment, "USD")),
        B.stats(stats),
        B.chart({
          title: "Balance over time",
          type: "line",
          categories: balanceSeries.categories,
          series: [{ label: "Balance", values: balanceSeries.values }],
          format: "currency",
          currency: "USD",
        }),
        rowsTable(plan.rows.slice(0, 12)),
      ],
    }
  },
})
