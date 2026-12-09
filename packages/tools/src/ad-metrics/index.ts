import { B, defineCompute, fmt, type TableBlock, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type AdValues = ValuesOf<typeof meta.fields>

const significant = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 6,
  minimumSignificantDigits: 2,
})

/** Standard currency for whole amounts; extra precision for tiny per-unit costs. */
const money = (value: number, currency: string, perUnit = false): string => {
  if (perUnit && value !== 0 && Math.abs(value) < 0.01) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumSignificantDigits: 6,
      minimumSignificantDigits: 2,
    }).format(value)
  }
  return fmt.currency(value, currency)
}

const percent = (fraction: number): string => {
  const value = fraction * 100
  if (value !== 0 && Math.abs(value) < 0.01) return `${significant.format(value)}%`
  return `${fmt.number(value, 4)}%`
}

const multiple = (value: number): string => {
  if (value !== 0 && Math.abs(value) < 0.01) return `${significant.format(value)}×`
  return `${fmt.number(value, 4)}×`
}

const info = B.notice(
  "info",
  "A planning metric, not a forecast.",
  "This page uses only the figures you enter and does not connect to an ad account. Platforms count clicks, impressions and conversions differently, so check the definitions in the report you use. Money uses the selected currency's standard minor units; per-unit costs below one cent keep six significant digits, and rates use up to four decimal places.",
)

const error = (body: string) => ({
  blocks: [B.notice("error", "Check the advertising figures.", body)],
})

const requireZeroOrMore = (label: string, value: number): void => {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or more.`)
}

const requireWhole = (label: string, value: number): void => {
  if (!Number.isInteger(value)) throw new Error(`${label} must be a whole number.`)
}

const table = (
  columns: ReadonlyArray<{ readonly label: string; readonly align?: "start" | "end" }>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
  title: string,
  csvName: string,
): TableBlock => ({
  kind: "table",
  columns,
  rows,
  title,
  csvName,
})

export default defineCompute(meta, {
  compute: (values: AdValues) => {
    try {
      requireZeroOrMore("Ad spend", values.spend)
      requireZeroOrMore("Clicks", values.clicks)
      requireZeroOrMore("Impressions", values.impressions)
      requireZeroOrMore("Conversions", values.conversions)
      requireZeroOrMore("Revenue", values.revenue)
      requireWhole("Clicks", values.clicks)
      requireWhole("Impressions", values.impressions)
      requireWhole("Conversions", values.conversions)

      if (values.mode === "cpc") {
        if (values.spend <= 0) throw new Error("Ad spend must be above zero.")
        if (values.clicks <= 0) throw new Error("Clicks must be above zero.")
        const cpc = values.spend / values.clicks
        if (!Number.isFinite(cpc)) throw new Error("Those figures are too large to calculate.")
        return {
          primaryText: `${money(cpc, values.currency, true)} per click`,
          blocks: [
            B.metric("Cost per click", money(cpc, values.currency, true), {
              caption: `${money(values.spend, values.currency)} spend · ${fmt.number(values.clicks, 0)} clicks`,
            }),
            B.stats([
              ["Ad spend", money(values.spend, values.currency)],
              ["Clicks", fmt.number(values.clicks, 0)],
              ["Cost per 100 clicks", money(cpc * 100, values.currency, true)],
              ["Cost per 1,000 clicks", money(cpc * 1000, values.currency, true)],
            ]),
            table(
              [
                { label: "Clicks", align: "end" },
                { label: "Cost per click", align: "end" },
              ],
              [100, 500, 1000, 5000].map((clicks) => [
                fmt.number(clicks, 0),
                money(values.spend / clicks, values.currency, true),
              ]),
              "Cost per click at other click counts",
              "cpc-scenarios.csv",
            ),
            info,
          ],
        }
      }

      if (values.mode === "cpm") {
        if (values.spend <= 0) throw new Error("Ad spend must be above zero.")
        if (values.impressions <= 0) throw new Error("Impressions must be above zero.")
        const cpm = (values.spend / values.impressions) * 1000
        if (!Number.isFinite(cpm)) throw new Error("Those figures are too large to calculate.")
        return {
          primaryText: `${money(cpm, values.currency, true)} CPM`,
          blocks: [
            B.metric("Cost per 1,000 impressions", money(cpm, values.currency, true), {
              caption: `${money(values.spend, values.currency)} spend · ${fmt.number(values.impressions, 0)} impressions`,
            }),
            B.stats([
              ["Ad spend", money(values.spend, values.currency)],
              ["Impressions", fmt.number(values.impressions, 0)],
              [
                "Cost per impression",
                money(values.spend / values.impressions, values.currency, true),
              ],
              ["CPM", money(cpm, values.currency, true)],
            ]),
            table(
              [
                { label: "Impressions", align: "end" },
                { label: "CPM at this spend", align: "end" },
              ],
              [1000, 10000, 100000].map((impressions) => [
                fmt.number(impressions, 0),
                money((values.spend / impressions) * 1000, values.currency, true),
              ]),
              "CPM at other impression counts",
              "cpm-scenarios.csv",
            ),
            info,
          ],
        }
      }

      if (values.mode === "ctr") {
        if (values.impressions <= 0) throw new Error("Impressions must be above zero.")
        if (values.clicks > values.impressions) {
          throw new Error("Clicks cannot exceed impressions.")
        }
        const ctr = values.clicks / values.impressions
        return {
          primaryText: `${percent(ctr)} click-through rate`,
          blocks: [
            B.metric("Click-through rate", percent(ctr), {
              caption: `${fmt.number(values.clicks, 0)} clicks · ${fmt.number(values.impressions, 0)} impressions`,
            }),
            B.stats([
              ["Clicks", fmt.number(values.clicks, 0)],
              ["Impressions", fmt.number(values.impressions, 0)],
              ["Clicks per 1,000 impressions", fmt.number(ctr * 1000, 4)],
              ["Clicks needed for 1%", fmt.number(Math.ceil(values.impressions * 0.01), 0)],
            ]),
            table(
              [
                { label: "CTR", align: "end" },
                { label: "Clicks needed", align: "end" },
              ],
              [0.005, 0.01, 0.02, 0.05].map((rate) => [
                percent(rate),
                fmt.number(Math.ceil(values.impressions * rate), 0),
              ]),
              "Clicks at common click-through rates",
              "ctr-scenarios.csv",
            ),
            info,
          ],
        }
      }

      if (values.mode === "roas") {
        if (values.spend <= 0) throw new Error("Ad spend must be above zero.")
        const roas = values.revenue / values.spend
        const net = values.revenue - values.spend
        if (![roas, net].every(Number.isFinite)) {
          throw new Error("Those figures are too large to calculate.")
        }
        return {
          primaryText: `${multiple(roas)} return on ad spend · ${money(net, values.currency)} net`,
          blocks: [
            B.metric("ROAS", multiple(roas), {
              caption: `${money(values.revenue, values.currency)} revenue · ${money(values.spend, values.currency)} spend`,
            }),
            B.stats([
              ["Revenue", money(values.revenue, values.currency)],
              ["Ad spend", money(values.spend, values.currency)],
              ["Net return", money(net, values.currency)],
              ["ROI", percent(roas - 1)],
            ]),
            table(
              [
                { label: "Target ROAS", align: "end" },
                { label: "Revenue needed", align: "end" },
                { label: "Net return", align: "end" },
              ],
              [2, 3, 4, 5].map((target) => [
                multiple(target),
                money(values.spend * target, values.currency),
                money(values.spend * target - values.spend, values.currency),
              ]),
              "Revenue needed for a target ROAS",
              "roas-scenarios.csv",
            ),
            info,
          ],
        }
      }

      if (values.mode === "conversion") {
        if (values.clicks <= 0) throw new Error("Clicks must be above zero.")
        if (values.conversions > values.clicks) {
          throw new Error("Conversions cannot exceed clicks.")
        }
        const rate = values.conversions / values.clicks
        const perConversion =
          values.conversions > 0 ? values.clicks / values.conversions : undefined
        const counts = [1, 2, 5, 10].filter((count) => count <= values.clicks)
        return {
          primaryText: `${percent(rate)} conversion rate`,
          blocks: [
            B.metric("Conversion rate", percent(rate), {
              caption: `${fmt.number(values.conversions, 0)} conversions · ${fmt.number(values.clicks, 0)} clicks`,
            }),
            B.stats([
              ["Conversions", fmt.number(values.conversions, 0)],
              ["Clicks", fmt.number(values.clicks, 0)],
              [
                "Clicks per conversion",
                perConversion === undefined ? "n/a (no conversions)" : fmt.number(perConversion, 2),
              ],
              ["Conversions needed for 10%", fmt.number(Math.ceil(values.clicks * 0.1), 0)],
            ]),
            table(
              [
                { label: "Conversions", align: "end" },
                { label: "Conversion rate", align: "end" },
              ],
              counts.map((count) => [fmt.number(count, 0), percent(count / values.clicks)]),
              "Conversion rate at other conversion counts",
              "conversion-scenarios.csv",
            ),
            info,
          ],
        }
      }

      throw new Error("Choose a metric.")
    } catch (cause) {
      return error(
        cause instanceof Error ? cause.message : "The advertising metric could not be calculated.",
      )
    }
  },
})
