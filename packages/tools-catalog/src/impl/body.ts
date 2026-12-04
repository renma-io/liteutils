import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "bmi-calculator",
  run: () => notImplemented("bmi-calculator", "native"),
}

const tool1: ToolModule = {
  slug: "tdee-calculator",
  run: () => notImplemented("tdee-calculator", "native"),
}

const tool2: ToolModule = {
  slug: "macro-calculator",
  run: () => notImplemented("macro-calculator", "native"),
}

const tool3: ToolModule = {
  slug: "body-fat-calculator",
  run: () => notImplemented("body-fat-calculator", "native"),
}

const tool4: ToolModule = {
  slug: "pace-calculator",
  run: () => notImplemented("pace-calculator", "native"),
}

const tool5: ToolModule = {
  slug: "one-rep-max",
  run: () => notImplemented("one-rep-max", "native"),
}

const tool6: ToolModule = {
  slug: "sleep-calculator",
  run: () => notImplemented("sleep-calculator", "native"),
}

const tool7: ToolModule = {
  slug: "heart-rate-zones",
  run: () => notImplemented("heart-rate-zones", "native"),
}

const tool8: ToolModule = {
  slug: "pregnancy-due-date",
  run: () => notImplemented("pregnancy-due-date", "native"),
}

const tool9: ToolModule = {
  slug: "water-intake",
  run: () => notImplemented("water-intake", "native"),
}

const tool10: ToolModule = {
  slug: "step-stride",
  run: () => notImplemented("step-stride", "native"),
}

const tool11: ToolModule = {
  slug: "waist-to-height",
  run: () => notImplemented("waist-to-height", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "bmi-calculator": tool0,
  "tdee-calculator": tool1,
  "macro-calculator": tool2,
  "body-fat-calculator": tool3,
  "pace-calculator": tool4,
  "one-rep-max": tool5,
  "sleep-calculator": tool6,
  "heart-rate-zones": tool7,
  "pregnancy-due-date": tool8,
  "water-intake": tool9,
  "step-stride": tool10,
  "waist-to-height": tool11,
}
