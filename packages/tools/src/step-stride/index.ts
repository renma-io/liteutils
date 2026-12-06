import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const rawSteps = values.steps
    if (!Number.isFinite(rawSteps) || rawSteps <= 0) {
      return invalid("Check the step count.", "Steps must be greater than zero.")
    }
    if (!Number.isInteger(rawSteps)) {
      return invalid("Check the step count.", "Steps must be a whole number.")
    }

    const rawStride = values.stride
    if (!Number.isFinite(rawStride) || rawStride < 0) {
      return invalid("Check the stride.", "Stride length cannot be negative.")
    }
    const strideUnit = values.strideUnit === "cm" ? "cm" : "m"
    const height = Number.isFinite(values.height) ? Math.max(0, values.height) : 0
    let strideM = strideUnit === "cm" ? rawStride / 100 : rawStride
    let estimated = false
    if (strideM <= 0) {
      if (height <= 0) {
        return invalid("Check the stride.", "Enter a stride length, or a height to estimate it.")
      }
      strideM = height * 0.00415
      estimated = true
    }
    if (strideM > 3) {
      return invalid("Check the stride.", "Stride length must be 3 m (300 cm) or less.")
    }

    const km = (rawSteps * strideM) / 1000
    const miles = km / 1.609344
    const outputUnit = values.outputUnit === "mi" ? "mi" : "km"
    const distance = outputUnit === "mi" ? miles : km
    const secondary = outputUnit === "mi" ? km : miles
    const secondaryUnit = outputUnit === "mi" ? "km" : "mi"
    const distanceText = `${fixed(distance, 2)} ${outputUnit}`
    const secondaryText = `${fixed(secondary, 2)} ${secondaryUnit}`

    return {
      primaryText: `Distance: ${distanceText}`,
      blocks: [
        B.metric("Distance", distanceText, {
          caption: `${whole(rawSteps)} steps · ${fixed(strideM, 2)} m stride${
            estimated ? " (estimated)" : ""
          }`,
        }),
        B.stats([
          ["Steps", whole(rawSteps)],
          [
            "Stride",
            `${fixed(strideM, 2)} m`,
            { caption: estimated ? "Estimated from height" : "Entered" },
          ],
          [outputUnit === "mi" ? "Kilometres" : "Miles", secondaryText],
          ...(estimated
            ? ([["Height estimate", `${decimal(height, 1)} cm × 0.415`]] as const)
            : []),
        ]),
        B.notice(
          "info",
          "Stride changes with pace, shoes and terrain.",
          "This is an estimate from an entered or height-based stride, not a measured route.",
        ),
      ],
    }
  },
})
