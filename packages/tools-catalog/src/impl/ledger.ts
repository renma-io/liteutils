import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "loan-calculator",
  run: () => notImplemented("loan-calculator", "native"),
}

const tool1: ToolModule = {
  slug: "compound-interest",
  run: () => notImplemented("compound-interest", "native"),
}

const tool2: ToolModule = {
  slug: "savings-goal",
  run: () => notImplemented("savings-goal", "native"),
}

const tool3: ToolModule = {
  slug: "tip-split",
  run: () => notImplemented("tip-split", "native"),
}

const tool4: ToolModule = {
  slug: "salary-converter",
  run: () => notImplemented("salary-converter", "native"),
}

const tool5: ToolModule = {
  slug: "vat-calculator",
  run: () => notImplemented("vat-calculator", "native"),
}

const tool6: ToolModule = {
  slug: "invoice-generator",
  run: () => notImplemented("invoice-generator", "native"),
}

const tool7: ToolModule = {
  slug: "quote-generator",
  run: () => notImplemented("quote-generator", "native"),
}

const tool8: ToolModule = {
  slug: "receipt-generator",
  run: () => notImplemented("receipt-generator", "native"),
}

const tool9: ToolModule = {
  slug: "profit-margin",
  run: () => notImplemented("profit-margin", "native"),
}

const tool10: ToolModule = {
  slug: "roi-calculator",
  run: () => notImplemented("roi-calculator", "native"),
}

const tool11: ToolModule = {
  slug: "unit-price",
  run: () => notImplemented("unit-price", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "loan-calculator": tool0,
  "compound-interest": tool1,
  "savings-goal": tool2,
  "tip-split": tool3,
  "salary-converter": tool4,
  "vat-calculator": tool5,
  "invoice-generator": tool6,
  "quote-generator": tool7,
  "receipt-generator": tool8,
  "profit-margin": tool9,
  "roi-calculator": tool10,
  "unit-price": tool11,
}
