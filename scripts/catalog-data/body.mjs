import { numberField, options, selectField, textField } from "./_helpers.mjs"

export default {
  "bmi-calculator": {
    fields: [
      selectField(
        "units",
        "Units",
        "metric",
        options(["metric", "Metric (cm, kg)"], ["imperial", "Imperial (in, lb)"]),
      ),
      numberField("height", "Height", 175, {
        min: 1,
        max: 300,
        step: 0.1,
        unit: "cm / in",
        hint: "Metric: centimetres. Imperial: inches (5 ft 9 in = 69 in).",
      }),
      numberField("weight", "Weight", 70, {
        min: 1,
        max: 1000,
        step: 0.1,
        unit: "kg / lb",
        hint: "Metric: kilograms. Imperial: pounds.",
      }),
    ],
    exampleInput: { units: "metric", height: "175", weight: "70" },
  },
  "tdee-calculator": {
    fields: [
      selectField("sex", "Sex", "male", options(["male", "Male"], ["female", "Female"]), {
        hint: "Used by the Mifflin-St Jeor BMR formula.",
      }),
      numberField("age", "Age", 30, { min: 15, max: 120, step: 1, unit: "years" }),
      numberField("height", "Height", 180, { min: 100, max: 250, step: 0.1, unit: "cm" }),
      numberField("weight", "Weight", 80, { min: 30, max: 400, step: 0.1, unit: "kg" }),
      selectField(
        "activity",
        "Activity",
        "moderate",
        options(
          ["sedentary", "Sedentary — little or no exercise"],
          ["light", "Light — 1–3 days a week"],
          ["moderate", "Moderate — 3–5 days a week"],
          ["active", "Active — 6–7 days a week"],
          ["very-active", "Very active — hard training or physical job"],
        ),
        { hint: "Pick the closest typical week." },
      ),
    ],
    exampleInput: {
      sex: "male",
      age: "30",
      height: "180",
      weight: "80",
      activity: "moderate",
    },
  },
  "macro-calculator": {
    fields: [
      numberField("calories", "Calories", 2200, { min: 1, max: 10000, step: 10, unit: "kcal" }),
      numberField("protein", "Protein", 30, { min: 0, max: 100, step: 1, unit: "%" }),
      numberField("carbs", "Carbs", 40, { min: 0, max: 100, step: 1, unit: "%" }),
      numberField("fat", "Fat", 30, { min: 0, max: 100, step: 1, unit: "%" }),
    ],
    exampleInput: { calories: "2200", protein: "30", carbs: "40", fat: "30" },
  },
  "body-fat-calculator": {
    fields: [
      selectField("sex", "Sex", "male", options(["male", "Male"], ["female", "Female"]), {
        hint: "The Navy formula uses a different tape set for each.",
      }),
      numberField("height", "Height", 180, { min: 100, max: 250, step: 0.1, unit: "cm" }),
      numberField("waist", "Waist", 85, {
        min: 30,
        max: 250,
        step: 0.1,
        unit: "cm",
        hint: "Men: at the navel. Women: at the narrowest point.",
      }),
      numberField("neck", "Neck", 38, { min: 20, max: 80, step: 0.1, unit: "cm" }),
      numberField("hip", "Hip", 95, {
        min: 30,
        max: 250,
        step: 0.1,
        unit: "cm",
        hint: "Required for the female formula; ignored for male.",
      }),
      numberField("weight", "Weight", 80, {
        min: 20,
        max: 400,
        step: 0.1,
        unit: "kg",
        hint: "Used for fat and lean mass.",
      }),
    ],
    exampleInput: {
      sex: "male",
      height: "180",
      waist: "85",
      neck: "38",
      hip: "95",
      weight: "80",
    },
  },
  "pace-calculator": {
    fields: [
      selectField(
        "mode",
        "Solve for",
        "time",
        options(["time", "Pace from time"], ["pace", "Time from pace"]),
      ),
      numberField("distance", "Distance", 10, { min: 0.01, max: 1000, step: 0.01 }),
      selectField(
        "distanceUnit",
        "Distance unit",
        "km",
        options(["km", "Kilometres"], ["mi", "Miles"]),
      ),
      numberField("hours", "Hours", 0, { min: 0, max: 99, step: 1 }),
      numberField("minutes", "Minutes", 50, { min: 0, max: 59, step: 1 }),
      numberField("seconds", "Seconds", 0, { min: 0, max: 59, step: 1 }),
      textField("pace", "Pace (min:sec)", "5:00", {
        hint: "Per kilometre or mile, matching the distance unit.",
      }),
    ],
    exampleInput: {
      mode: "time",
      distance: "10",
      distanceUnit: "km",
      hours: "0",
      minutes: "50",
      seconds: "0",
      pace: "5:00",
    },
  },
  "one-rep-max": {
    fields: [
      numberField("weight", "Weight lifted", 100, { min: 0.1, max: 1000, step: 0.5, unit: "kg" }),
      numberField("reps", "Reps", 5, { min: 1, max: 30, step: 1 }),
    ],
    exampleInput: { weight: "100", reps: "5" },
  },
  "sleep-calculator": {
    fields: [
      selectField(
        "mode",
        "I know my…",
        "wake",
        options(["wake", "Wake time"], ["bedtime", "Bedtime"]),
      ),
      textField("wakeTime", "Wake time", "07:00", {
        hint: "24-hour or 12-hour, for example 07:00 or 7:00 AM.",
      }),
      textField("bedtime", "Bedtime", "23:00", {
        hint: "Used when solving from a bedtime.",
      }),
      numberField("cycles", "Target cycles", 6, {
        min: 1,
        max: 12,
        step: 1,
        hint: "90 minutes per cycle, plus 15 minutes to fall asleep.",
      }),
    ],
    exampleInput: {
      mode: "wake",
      wakeTime: "07:00",
      bedtime: "23:00",
      cycles: "6",
    },
  },
  "heart-rate-zones": {
    fields: [
      selectField(
        "method",
        "Max HR source",
        "age",
        options(["age", "From age (220 − age)"], ["max", "Enter max HR"]),
      ),
      numberField("age", "Age", 30, { min: 10, max: 100, step: 1, unit: "years" }),
      numberField("maxHr", "Max HR", 190, { min: 100, max: 230, step: 1, unit: "bpm" }),
      numberField("restingHr", "Resting HR", 0, {
        min: 0,
        max: 150,
        step: 1,
        unit: "bpm",
        hint: "Optional. Leave at 0 to base zones on max HR; add it for a personal reserve.",
      }),
    ],
    exampleInput: { method: "age", age: "30", maxHr: "190", restingHr: "0" },
  },
  "pregnancy-due-date": {
    fields: [
      selectField(
        "method",
        "Date to use",
        "lmp",
        options(["lmp", "Last menstrual period (LMP)"], ["conception", "Conception date"]),
      ),
      textField("date", "Date", "2026-01-01", { hint: "Use YYYY-MM-DD." }),
    ],
    exampleInput: { method: "lmp", date: "2026-01-01" },
  },
  "water-intake": {
    fields: [
      numberField("weight", "Weight", 70, { min: 20, max: 400, step: 0.1, unit: "kg" }),
      numberField("exercise", "Exercise", 60, { min: 0, max: 600, step: 5, unit: "min/day" }),
      selectField(
        "climate",
        "Climate",
        "temperate",
        options(["temperate", "Temperate"], ["hot", "Hot or humid"], ["cold", "Cold"]),
      ),
    ],
    exampleInput: { weight: "70", exercise: "60", climate: "temperate" },
  },
  "step-stride": {
    fields: [
      numberField("steps", "Steps", 10000, { min: 1, max: 200000, step: 100 }),
      numberField("stride", "Stride length", 0.75, {
        min: 0,
        max: 3,
        step: 0.01,
        unit: "m / cm",
        hint: "Set 0 to estimate from height.",
      }),
      selectField(
        "strideUnit",
        "Stride unit",
        "m",
        options(["m", "Metres"], ["cm", "Centimetres"]),
      ),
      numberField("height", "Height (optional)", 175, {
        min: 0,
        max: 250,
        step: 0.1,
        unit: "cm",
        hint: "Used only when stride is 0.",
      }),
      selectField(
        "outputUnit",
        "Output unit",
        "km",
        options(["km", "Kilometres"], ["mi", "Miles"]),
      ),
    ],
    exampleInput: {
      steps: "10000",
      stride: "0.75",
      strideUnit: "m",
      height: "175",
      outputUnit: "km",
    },
  },
  "waist-to-height": {
    fields: [
      numberField("waist", "Waist", 80, {
        min: 30,
        max: 250,
        step: 0.1,
        unit: "cm",
        hint: "Measure at the narrowest point, keeping the tape level.",
      }),
      numberField("height", "Height", 175, { min: 100, max: 250, step: 0.1, unit: "cm" }),
    ],
    exampleInput: { waist: "80", height: "175" },
  },
}
