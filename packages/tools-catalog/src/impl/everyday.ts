import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "unit-converter",
  run: () => notImplemented("unit-converter", "native"),
}

const tool1: ToolModule = {
  slug: "timezone-converter",
  run: () => notImplemented("timezone-converter", "native"),
}

const tool2: ToolModule = {
  slug: "number-base-converter",
  run: () => notImplemented("number-base-converter", "native"),
}

const tool3: ToolModule = {
  slug: "roman-numeral-converter",
  run: () => notImplemented("roman-numeral-converter", "native"),
}

const tool4: ToolModule = {
  slug: "fuel-economy-converter",
  run: () => notImplemented("fuel-economy-converter", "native"),
}

const tool5: ToolModule = {
  slug: "typography-converter",
  run: () => notImplemented("typography-converter", "native"),
}

const tool6: ToolModule = {
  slug: "date-difference",
  run: () => notImplemented("date-difference", "native"),
}

const tool7: ToolModule = {
  slug: "age-calculator",
  run: () => notImplemented("age-calculator", "native"),
}

const tool8: ToolModule = {
  slug: "percentage-calculator",
  run: () => notImplemented("percentage-calculator", "native"),
}

const tool9: ToolModule = {
  slug: "random-picker",
  run: () => notImplemented("random-picker", "native"),
}

const tool10: ToolModule = {
  slug: "qr-generator",
  run: () => notImplemented("qr-generator", "native"),
}

const tool11: ToolModule = {
  slug: "qr-scanner",
  run: () => notImplemented("qr-scanner", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "unit-converter": tool0,
  "timezone-converter": tool1,
  "number-base-converter": tool2,
  "roman-numeral-converter": tool3,
  "fuel-economy-converter": tool4,
  "typography-converter": tool5,
  "date-difference": tool6,
  "age-calculator": tool7,
  "percentage-calculator": tool8,
  "random-picker": tool9,
  "qr-generator": tool10,
  "qr-scanner": tool11,
}
