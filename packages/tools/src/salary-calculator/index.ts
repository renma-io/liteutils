import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    if (!Number.isFinite(values.hoursPerWeek) || values.hoursPerWeek <= 0) {
      return {
        blocks: [B.notice("error", "Check the hours.", "Hours per week must be above zero.")],
      }
    }
    if (values.hoursPerWeek > 168) {
      return {
        blocks: [B.notice("error", "Check the hours.", "A week only has 168 hours.")],
      }
    }
    if (!Number.isFinite(values.weeksPerYear) || values.weeksPerYear <= 0) {
      return {
        blocks: [B.notice("error", "Check the weeks.", "Weeks per year must be above zero.")],
      }
    }
    if (values.weeksPerYear > 53) {
      return {
        blocks: [B.notice("error", "Check the weeks.", "Keep paid weeks at 53 or less.")],
      }
    }

    const hoursPerYear = values.hoursPerWeek * values.weeksPerYear
    let hourly: number
    if (values.mode === "annual") {
      if (!Number.isFinite(values.annualSalary) || values.annualSalary <= 0) {
        return {
          blocks: [
            B.notice("error", "Check the annual salary.", "Enter an annual salary above zero."),
          ],
        }
      }
      hourly = values.annualSalary / hoursPerYear
    } else {
      if (!Number.isFinite(values.hourlyRate) || values.hourlyRate <= 0) {
        return {
          blocks: [B.notice("error", "Check the hourly rate.", "Enter an hourly rate above zero.")],
        }
      }
      hourly = values.hourlyRate
    }

    const weekly = hourly * values.hoursPerWeek
    const annual = weekly * values.weeksPerYear
    const monthly = annual / 12
    const annualText = fmt.currency(annual, "USD")
    const source =
      values.mode === "annual"
        ? `From ${fmt.currency(values.annualSalary, "USD")} a year`
        : `From ${fmt.currency(hourly, "USD")}/hour`

    return {
      primaryText: annualText,
      blocks: [
        B.metric("Annual", annualText, {
          caption: `${source} · ${fmt.number(hoursPerYear, 0)} paid hours`,
        }),
        B.stats([
          ["Hourly", fmt.currency(hourly, "USD")],
          ["Weekly", fmt.currency(weekly, "USD")],
          ["Monthly", fmt.currency(monthly, "USD")],
          [
            "Paid hours/year",
            `${fmt.number(hoursPerYear, 0)} (${fmt.number(values.hoursPerWeek, 2)} h/week × ${fmt.number(values.weeksPerYear, 2)} weeks)`,
          ],
        ]),
        B.notice(
          "info",
          "Gross pay, before deductions.",
          "Taxes, benefits, pension contributions and other deductions are not included.",
        ),
      ],
    }
  },
})
