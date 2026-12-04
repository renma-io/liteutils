import { defineGeneratorTool, fail, optionNumber, optionString } from "./core.ts"
import type { ToolModule } from "../index.ts"

const positive = (value: number, label: string): number => {
  if (!Number.isFinite(value) || value <= 0) return fail(`${label} must be greater than zero.`)
  return value
}

const fixed = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "—"

const decimal = (value: number, digits = 1): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)

const whole = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))

const clock = (minutes: number): string => {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`
}

const duration = (totalSeconds: number): string => {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`
}

const hoursMinutes = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes))
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`
}

const parseClock = (value: string): number | undefined => {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(value.trim())
  if (match === null) return undefined
  const rawHours = Number(match[1])
  const minutes = Number(match[2])
  const meridiem = match[3]?.toLowerCase()
  if (!Number.isInteger(rawHours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return undefined
  }
  if (meridiem === "am" || meridiem === "pm") {
    if (rawHours < 1 || rawHours > 12) return undefined
    const hours = (rawHours % 12) + (meridiem === "pm" ? 12 : 0)
    return hours * 60 + minutes
  }
  if (rawHours < 0 || rawHours > 23) return undefined
  return rawHours * 60 + minutes
}

const parsePace = (value: string): number | undefined => {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(value.trim())
  if (match === null) return undefined
  return Number(match[1]) * 60 + Number(match[2])
}

const DAY_MS = 86_400_000

const parseIsoDate = (value: string): number | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1900 || year > 2100) return undefined
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined
  }
  return time
}

const isoDate = (time: number): string => new Date(time).toISOString().slice(0, 10)

const weekday = (time: number): string =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(time))

const bmiBand = (bmi: number): string => {
  if (bmi < 18.5) return "Underweight"
  if (bmi < 25) return "Healthy range"
  if (bmi < 30) return "Overweight"
  return "Obesity"
}

const bmiCalculator = defineGeneratorTool("bmi-calculator", (input) => {
  const units = optionString(input, "units", "metric") === "imperial" ? "imperial" : "metric"
  const height = positive(optionNumber(input, "height", 175), "Height")
  const weight = positive(optionNumber(input, "weight", 70), "Weight")
  const metric = units === "metric"
  const heightM = metric ? height / 100 : height * 0.0254
  const weightKg = metric ? weight : weight * 0.45359237
  if (heightM < 0.5 || heightM > 3) return fail("Enter a height between 50 cm and 3 m (20–118 in).")
  if (weightKg < 10 || weightKg > 500)
    return fail("Enter a weight between 10 and 500 kg (22–1,102 lb).")

  const bmi = weightKg / heightM ** 2
  const lowKg = 18.5 * heightM ** 2
  const highKg = 24.9 * heightM ** 2
  const lowLb = lowKg / 0.45359237
  const highLb = highKg / 0.45359237
  const range = metric
    ? `${decimal(lowKg, 1)}–${decimal(highKg, 1)} kg (${decimal(lowLb, 1)}–${decimal(highLb, 1)} lb)`
    : `${decimal(lowLb, 1)}–${decimal(highLb, 1)} lb (${decimal(lowKg, 1)}–${decimal(highKg, 1)} kg)`
  const heightText = metric
    ? `${decimal(height, 1)} cm`
    : `${decimal(height, 1)} in (${Math.floor(height / 12)} ft ${decimal(height % 12, 1)} in)`
  const weightText = metric ? `${decimal(weight, 1)} kg` : `${decimal(weight, 1)} lb`

  return [
    `BMI: ${fixed(bmi, 1)}`,
    `Band: ${bmiBand(bmi)} · healthy BMI is 18.5–24.9`,
    `Height: ${heightText} · weight: ${weightText}`,
    `Healthy weight for this height: ${range}`,
    "",
    "BMI is a screening estimate, not a diagnosis or medical advice. It does not measure body fat or account for muscle.",
  ].join("\n")
})

const ACTIVITY_FACTORS: Readonly<Record<string, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  "very-active": 1.9,
}

const ACTIVITY_LABELS: Readonly<Record<string, string>> = {
  sedentary: "Sedentary",
  light: "Light",
  moderate: "Moderate",
  active: "Active",
  "very-active": "Very active",
}

const tdeeCalculator = defineGeneratorTool("tdee-calculator", (input) => {
  const sex = optionString(input, "sex", "male")
  const age = optionNumber(input, "age", 30)
  const height = positive(optionNumber(input, "height", 180), "Height")
  const weight = positive(optionNumber(input, "weight", 80), "Weight")
  const activityKey = optionString(input, "activity", "moderate")
  if (sex !== "male" && sex !== "female")
    return fail("Choose male or female for the Mifflin-St Jeor formula.")
  if (!Number.isInteger(age) || age < 15 || age > 120)
    return fail("Age must be a whole number between 15 and 120.")
  if (height < 100 || height > 250) return fail("Height must be between 100 and 250 cm.")
  if (weight < 30 || weight > 400) return fail("Weight must be between 30 and 400 kg.")
  const factor = ACTIVITY_FACTORS[activityKey]
  if (factor === undefined) return fail("Choose an activity level.")
  const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === "male" ? 5 : -161)
  const tdee = bmr * factor
  const label = ACTIVITY_LABELS[activityKey] ?? activityKey

  return [
    `BMR (Mifflin-St Jeor): ${whole(bmr)} kcal/day`,
    `Activity: ${label} (×${fixed(factor, 2)})`,
    `TDEE (estimated daily needs): ${whole(tdee)} kcal/day`,
    "",
    `Inputs: ${sex}, ${whole(age)} years, ${decimal(height, 1)} cm, ${decimal(weight, 1)} kg`,
    "A planning estimate. Body composition, pregnancy, illness, and training load can move real needs well away from this number. Not medical advice.",
  ].join("\n")
})

const macroCalculator = defineGeneratorTool("macro-calculator", (input) => {
  const calories = positive(optionNumber(input, "calories", 2200), "Calories")
  const protein = optionNumber(input, "protein", 30)
  const carbs = optionNumber(input, "carbs", 40)
  const fat = optionNumber(input, "fat", 30)
  if ([protein, carbs, fat].some((value) => value < 0 || value > 100)) {
    return fail("Each macro percentage must be between 0 and 100.")
  }
  const total = protein + carbs + fat
  if (Math.abs(total - 100) > 0.01) {
    return fail(
      `Protein, carbs, and fat must add up to 100%. They add up to ${decimal(total, 1)}%.`,
    )
  }
  const grams = (percent: number, kcalPerGram: number): number =>
    Math.round((calories * percent) / 100 / kcalPerGram)
  const proteinGrams = grams(protein, 4)
  const carbGrams = grams(carbs, 4)
  const fatGrams = grams(fat, 9)

  return [
    `${whole(calories)} kcal · ${decimal(protein, 1)}% protein / ${decimal(carbs, 1)}% carbs / ${decimal(fat, 1)}% fat`,
    "",
    `Protein: ${proteinGrams} g (${whole((calories * protein) / 100)} kcal)`,
    `Carbs: ${carbGrams} g (${whole((calories * carbs) / 100)} kcal)`,
    `Fat: ${fatGrams} g (${whole((calories * fat) / 100)} kcal)`,
    "",
    "Grams are rounded. Protein and carbs supply 4 kcal/g; fat supplies 9 kcal/g.",
    "A planning estimate, not medical or dietetic advice.",
  ].join("\n")
})

const bodyFatBand = (percent: number, sex: string): string => {
  if (sex === "male") {
    if (percent < 6) return "Essential fat"
    if (percent < 14) return "Athletic"
    if (percent < 18) return "Fitness"
    if (percent < 25) return "Average"
    return "Obese"
  }
  if (percent < 14) return "Essential fat"
  if (percent < 21) return "Athletic"
  if (percent < 25) return "Fitness"
  if (percent < 32) return "Average"
  return "Obese"
}

const bodyFatCalculator = defineGeneratorTool("body-fat-calculator", (input) => {
  const sex = optionString(input, "sex", "male")
  const height = positive(optionNumber(input, "height", 180), "Height")
  const waist = positive(optionNumber(input, "waist", 85), "Waist")
  const neck = positive(optionNumber(input, "neck", 38), "Neck")
  const hip = optionNumber(input, "hip", 95)
  const weight = positive(optionNumber(input, "weight", 80), "Weight")
  if (sex !== "male" && sex !== "female") return fail("Choose male or female for the Navy formula.")

  let bodyFat: number
  if (sex === "male") {
    if (waist <= neck) return fail("Waist must be larger than neck for the male Navy formula.")
    bodyFat =
      495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450
  } else {
    if (hip <= 0) return fail("Hip must be greater than zero for the female Navy formula.")
    if (waist + hip <= neck) {
      return fail("Waist plus hip must be larger than neck for the female Navy formula.")
    }
    bodyFat =
      495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(height)) - 450
  }
  if (!Number.isFinite(bodyFat) || bodyFat <= 0 || bodyFat >= 75) {
    return fail(
      "These measurements fall outside the Navy formula's range. Re-check the tape values.",
    )
  }

  const fatMass = (weight * bodyFat) / 100
  const leanMass = weight - fatMass
  const hipText = sex === "female" ? ` · hip ${decimal(hip, 1)} cm` : ""

  return [
    `Body fat: ${fixed(bodyFat, 1)}%`,
    `Band: ${bodyFatBand(bodyFat, sex)} (ACE ranges; screening only)`,
    `Fat mass: ${decimal(fatMass, 1)} kg`,
    `Lean mass: ${decimal(leanMass, 1)} kg`,
    "",
    `Navy method: ${sex} · height ${decimal(height, 1)} cm · waist ${decimal(waist, 1)} cm · neck ${decimal(neck, 1)} cm${hipText}`,
    `Weight: ${decimal(weight, 1)} kg`,
    "",
    "The Navy tape method is a field estimate. Measurement technique and hydration change the result; it is not a DEXA scan or medical advice.",
  ].join("\n")
})

const STANDARD_RACES = [
  ["5K", 5],
  ["10K", 10],
  ["Half marathon", 21.0975],
  ["Marathon", 42.195],
] as const

const paceCalculator = defineGeneratorTool("pace-calculator", (input) => {
  const mode = optionString(input, "mode", "time") === "pace" ? "pace" : "time"
  const distance = positive(optionNumber(input, "distance", 10), "Distance")
  const unit = optionString(input, "distanceUnit", "km") === "mi" ? "mi" : "km"
  const distanceKm = unit === "mi" ? distance * 1.609344 : distance

  let totalSeconds: number
  let paceSecPerKm: number
  if (mode === "pace") {
    const paceSeconds = parsePace(optionString(input, "pace", "5:00"))
    if (paceSeconds === undefined || paceSeconds <= 0) {
      return fail("Enter pace as minutes:seconds, for example 5:00.")
    }
    const paceSecPerUnit = paceSeconds
    paceSecPerKm = unit === "mi" ? paceSecPerUnit / 1.609344 : paceSecPerUnit
    totalSeconds = paceSecPerUnit * distance
  } else {
    const hours = Math.max(0, optionNumber(input, "hours", 0))
    const minutes = Math.max(0, optionNumber(input, "minutes", 50))
    const seconds = Math.max(0, optionNumber(input, "seconds", 0))
    totalSeconds = hours * 3600 + minutes * 60 + seconds
    if (totalSeconds <= 0) return fail("Add a finish time, or switch to time from pace.")
    paceSecPerKm = totalSeconds / distanceKm
  }

  const paceSecPerUnit = unit === "mi" ? paceSecPerKm * 1.609344 : paceSecPerKm
  const paceSecPerMile = paceSecPerKm * 1.609344
  const speedKmh = 3600 / paceSecPerKm
  const speedMph = 3600 / paceSecPerMile
  const raceLines = STANDARD_RACES.map(
    ([name, raceKm]) => `${name} (${fixed(raceKm, 2)} km): ${duration(paceSecPerKm * raceKm)}`,
  )

  return [
    `Pace: ${duration(paceSecPerUnit)} /${unit} · ${duration(unit === "mi" ? paceSecPerKm : paceSecPerMile)} /${unit === "mi" ? "km" : "mi"}`,
    `Speed: ${fixed(speedKmh, 1)} km/h · ${fixed(speedMph, 1)} mph`,
    `Finish: ${duration(totalSeconds)} over ${decimal(distance, 2)} ${unit}`,
    "",
    "At this even pace:",
    ...raceLines,
    "",
    "Assumes an even effort. Hills, heat, and fatigue change real splits.",
  ].join("\n")
})

const oneRepMax = defineGeneratorTool("one-rep-max", (input) => {
  const weight = positive(optionNumber(input, "weight", 100), "Weight")
  const reps = optionNumber(input, "reps", 5)
  if (!Number.isInteger(reps) || reps < 1 || reps > 30) {
    return fail("Reps must be a whole number between 1 and 30.")
  }
  const epley = weight * (1 + reps / 30)
  const brzycki = weight * (36 / (37 - reps))
  const lombardi = weight * reps ** 0.1
  const average = (epley + brzycki + lombardi) / 3
  const loads = [95, 90, 85, 80, 75, 70].map(
    (percent) => `${percent}%: ${fixed((average * percent) / 100, 1)} kg`,
  )

  return [
    `${decimal(weight, 1)} kg × ${whole(reps)} ${reps === 1 ? "rep" : "reps"}`,
    "",
    `Epley: ${fixed(epley, 1)} kg`,
    `Brzycki: ${fixed(brzycki, 1)} kg`,
    `Lombardi: ${fixed(lombardi, 1)} kg`,
    `Average 1RM: ${fixed(average, 1)} kg`,
    "",
    "Training loads from the average:",
    ...loads,
    "",
    "1RM formulas are estimates. They are least reliable above 10 reps, and all assume a genuine max-effort set.",
  ].join("\n")
})

const sleepCalculator = defineGeneratorTool("sleep-calculator", (input) => {
  const mode = optionString(input, "mode", "wake") === "bedtime" ? "bedtime" : "wake"
  const wake = parseClock(optionString(input, "wakeTime", "07:00"))
  const bed = parseClock(optionString(input, "bedtime", "23:00"))
  const target = mode === "bedtime" ? bed : wake
  if (target === undefined) {
    return fail(
      mode === "bedtime"
        ? "Enter a bedtime as HH:MM, for example 23:00."
        : "Enter a wake time as HH:MM, for example 07:00.",
    )
  }
  const cycles = optionNumber(input, "cycles", 6)
  if (!Number.isInteger(cycles) || cycles < 1 || cycles > 12) {
    return fail("Target cycles must be a whole number between 1 and 12.")
  }

  const cycleList = [...new Set([4, 5, 6, cycles])].toSorted((left, right) => left - right)
  const column = mode === "bedtime" ? "Wake" : "Bedtime"
  const rows = cycleList.map((count) => {
    const sleepMinutes = count * 90
    const shifted = mode === "bedtime" ? target + 15 + sleepMinutes : target - 15 - sleepMinutes
    const marker = count === cycles ? "  ←" : ""
    return `${count} cycles   ${hoursMinutes(sleepMinutes)}   ${clock(shifted)}${marker}`
  })

  return [
    mode === "bedtime"
      ? `Bedtime ${clock(target)} · 15 min to fall asleep`
      : `Wake ${clock(target)} · 15 min to fall asleep`,
    `Target: ${cycles} cycles (${hoursMinutes(cycles * 90)} sleep)`,
    "",
    `Cycles   Sleep      ${column}`,
    ...rows,
    "",
    "Cycles average 90 minutes. The 15-minute buffer is time to fall asleep, not sleep. A planning estimate, not medical advice.",
  ].join("\n")
})

const heartRateZones = defineGeneratorTool("heart-rate-zones", (input) => {
  const method = optionString(input, "method", "age") === "max" ? "max" : "age"
  const age = optionNumber(input, "age", 30)
  const enteredMax = optionNumber(input, "maxHr", 190)
  const resting = Math.max(0, optionNumber(input, "restingHr", 0))
  let maxHr: number
  let source: string
  if (method === "max") {
    maxHr = enteredMax
    source = "entered max HR"
  } else {
    if (!Number.isInteger(age) || age < 10 || age > 100) {
      return fail("Age must be a whole number between 10 and 100.")
    }
    maxHr = 220 - age
    source = `220 − ${age}`
  }
  if (maxHr < 100 || maxHr > 230) return fail("Max HR must be between 100 and 230 bpm.")
  if (resting >= maxHr) return fail("Resting HR must be lower than max HR.")
  const reserve = maxHr - resting
  const zones = [
    [1, 0.5, 0.6, "Very light"],
    [2, 0.6, 0.7, "Light"],
    [3, 0.7, 0.8, "Moderate"],
    [4, 0.8, 0.9, "Hard"],
    [5, 0.9, 1, "Maximum"],
  ] as const
  const rows = zones.map(([zone, low, high, label]) => {
    const lowBpm = Math.round(resting + reserve * low)
    const highBpm = Math.round(resting + reserve * high)
    return `Zone ${zone}  ${Math.round(low * 100)}–${Math.round(high * 100)}%  ${lowBpm}–${highBpm} bpm  ${label}`
  })

  return [
    `Max HR: ${whole(maxHr)} bpm (${source})`,
    resting > 0
      ? `Resting HR: ${whole(resting)} bpm · reserve ${whole(reserve)} bpm`
      : "Resting HR: not provided — using a 0 bpm resting value",
    resting > 0
      ? "Karvonen zones: resting + intensity × reserve"
      : "Karvonen zones: resting 0, so intensity × max HR",
    "",
    ...rows,
    "",
    "Training zones are estimates, not medical advice. Max-HR formulas vary from person to person.",
  ].join("\n")
})

const pregnancyDueDate = defineGeneratorTool("pregnancy-due-date", (input) => {
  const method = optionString(input, "method", "lmp") === "conception" ? "conception" : "lmp"
  const entered = parseIsoDate(optionString(input, "date", "2026-01-01"))
  if (entered === undefined) return fail("Enter a date as YYYY-MM-DD, for example 2026-01-01.")

  const lmp = method === "conception" ? entered - 14 * DAY_MS : entered
  const due = lmp + 280 * DAY_MS
  const methodLine =
    method === "conception"
      ? "Conception date + 266 days (estimated LMP + 280 days)"
      : "Naegele rule — LMP + 280 days"

  return [
    `Due date: ${isoDate(due)} (${weekday(due)})`,
    `Method: ${methodLine}`,
    method === "conception"
      ? `Estimated LMP: ${isoDate(lmp)}`
      : `Estimated conception: ${isoDate(lmp + 14 * DAY_MS)}`,
    "",
    "Trimester dates:",
    `First (weeks 0–13): ${isoDate(lmp)} → ${isoDate(lmp + 97 * DAY_MS)}`,
    `Second (weeks 14–27): ${isoDate(lmp + 98 * DAY_MS)} → ${isoDate(lmp + 195 * DAY_MS)}`,
    `Third (weeks 28–40): ${isoDate(lmp + 196 * DAY_MS)} → ${isoDate(due)}`,
    `Full-term window (37–42 weeks): ${isoDate(due - 21 * DAY_MS)} → ${isoDate(due + 14 * DAY_MS)}`,
    "",
    "This is an estimate, not medical advice. Confirm the date with a clinician.",
  ].join("\n")
})

const waterIntake = defineGeneratorTool("water-intake", (input) => {
  const weight = positive(optionNumber(input, "weight", 70), "Weight")
  const exercise = Math.max(0, optionNumber(input, "exercise", 60))
  const climate = optionString(input, "climate", "temperate")
  const climateLabel =
    climate === "hot" ? "Hot or humid" : climate === "cold" ? "Cold" : "Temperate"
  const climateFactor = climate === "hot" ? 1.1 : 1
  const base = weight * 0.035
  const exerciseLitres = (exercise / 60) * 0.35
  const litres = (base + exerciseLitres) * climateFactor

  return [
    `Water estimate: ${fixed(litres, 1)} L/day`,
    `Cups (240 ml): ${fixed(litres / 0.24, 1)}`,
    `Millilitres: ${whole(litres * 1000)} ml`,
    `US fluid ounces: ${fixed(litres / 0.0295735295625, 1)}`,
    "",
    `Base: ${fixed(base, 2)} L (35 ml/kg)`,
    `Exercise: ${fixed(exerciseLitres, 2)} L (350 ml/hour)`,
    `Climate: ${climateLabel} (×${fixed(climateFactor, 2)})`,
    "",
    "A fluid estimate only. Food, health, medication, and weather change real needs. Not medical advice.",
  ].join("\n")
})

const stepStride = defineGeneratorTool("step-stride", (input) => {
  const rawSteps = positive(optionNumber(input, "steps", 10000), "Steps")
  if (!Number.isInteger(rawSteps)) return fail("Steps must be a whole number.")
  const rawStride = optionNumber(input, "stride", 0.75)
  if (rawStride < 0) return fail("Stride length cannot be negative.")
  const strideUnit = optionString(input, "strideUnit", "m") === "cm" ? "cm" : "m"
  const height = Math.max(0, optionNumber(input, "height", 175))
  let strideM = strideUnit === "cm" ? rawStride / 100 : rawStride
  let estimated = false
  if (strideM <= 0) {
    if (height <= 0) return fail("Enter a stride length, or a height to estimate it.")
    strideM = height * 0.00415
    estimated = true
  }
  if (strideM > 3) return fail("Stride length must be 3 m (300 cm) or less.")

  const km = (rawSteps * strideM) / 1000
  const miles = km / 1.609344
  const outputUnit = optionString(input, "outputUnit", "km") === "mi" ? "mi" : "km"
  const primary = outputUnit === "mi" ? `${fixed(miles, 2)} mi` : `${fixed(km, 2)} km`
  const secondary = outputUnit === "mi" ? `${fixed(km, 2)} km` : `${fixed(miles, 2)} mi`

  return [
    `Distance: ${primary} (${secondary})`,
    `Steps: ${whole(rawSteps)}`,
    `Stride: ${fixed(strideM, 2)} m${estimated ? " (estimated from height)" : ""}`,
    ...(estimated ? [`Height estimate: ${decimal(height, 1)} cm × 0.415`] : []),
    "",
    "Stride changes with pace, shoes, and terrain. This is an estimate, not a measured route.",
  ].join("\n")
})

const waistToHeight = defineGeneratorTool("waist-to-height", (input) => {
  const waist = positive(optionNumber(input, "waist", 80), "Waist")
  const height = positive(optionNumber(input, "height", 175), "Height")
  const ratio = waist / height
  const band = ratio < 0.4 ? "Under" : ratio < 0.5 ? "Healthy" : ratio < 0.6 ? "Increased" : "High"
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

  return [
    `Waist-to-height ratio: ${fixed(ratio, 2)}`,
    `Risk band: ${band} (${bandRange}) — ${bandNote}`,
    `Waist: ${decimal(waist, 1)} cm · height: ${decimal(height, 1)} cm`,
    `Healthy band at this height: ${fixed(height * 0.4, 1)}–${fixed(height * 0.49, 1)} cm waist`,
    `Waist at the 0.50 target: ${fixed(height * 0.5, 1)} cm`,
    "",
    "Below 0.5 is the common screening target. This is a screening estimate, not medical advice.",
  ].join("\n")
})

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "bmi-calculator": bmiCalculator,
  "tdee-calculator": tdeeCalculator,
  "macro-calculator": macroCalculator,
  "body-fat-calculator": bodyFatCalculator,
  "pace-calculator": paceCalculator,
  "one-rep-max": oneRepMax,
  "sleep-calculator": sleepCalculator,
  "heart-rate-zones": heartRateZones,
  "pregnancy-due-date": pregnancyDueDate,
  "water-intake": waterIntake,
  "step-stride": stepStride,
  "waist-to-height": waistToHeight,
}
