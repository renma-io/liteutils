import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const waist = values.waist
    const height = values.height
    if (!Number.isFinite(waist) || waist <= 0) {
      return invalid("Check the waist.", "Waist must be greater than zero.")
    }
    if (!Number.isFinite(height) || height <= 0) {
      return invalid("Check the height.", "Height must be greater than zero.")
    }

    const ratio = waist / height
    const band =
      ratio < 0.4 ? "Under" : ratio < 0.5 ? "Healthy" : ratio < 0.6 ? "Increased" : "High"
    const bandRange =
      band === "Under"
        ? "below 0.40"
        : band === "Healthy"
          ? "0.40–0.49"
          : band === "Increased"
            ? "0.50–0.59"
            : "0.60+"
    const bandNote =
      band === "Under"
        ? "Below the usual screening band."
        : band === "Healthy"
          ? "Within the common healthy band."
          : band === "Increased"
            ? "Above the common 0.50 target."
            : "Well above the common 0.50 target."
    const ratioText = fixed(ratio, 2)
    const healthyLow = fixed(height * 0.4, 1)
    const healthyHigh = fixed(height * 0.49, 1)
    const target = fixed(height * 0.5, 1)

    return {
      primaryText: `Waist-to-height ratio: ${ratioText}`,
      blocks: [
        B.metric("Waist-to-height ratio", ratioText, {
          caption: `${band} · ${bandRange}`,
        }),
        B.stats([
          ["Risk band", `${band} (${bandRange})`, { caption: bandNote }],
          ["Waist", `${decimal(waist, 1)} cm`],
          ["Height", `${decimal(height, 1)} cm`],
          ["Healthy waist range", `${healthyLow}–${healthyHigh} cm`],
          ["0.50 target", `${target} cm`],
        ]),
        B.notice(
          "info",
          "Below 0.5 is the common screening target.",
          "This is a screening estimate, not medical advice. Waist measurement technique changes the ratio.",
        ),
      ],
    }
  },
})
