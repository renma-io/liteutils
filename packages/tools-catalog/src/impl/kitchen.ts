import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "recipe-scaler",
  run: () => notImplemented("recipe-scaler", "native"),
}

const tool1: ToolModule = {
  slug: "baking-pan-converter",
  run: () => notImplemented("baking-pan-converter", "native"),
}

const tool2: ToolModule = {
  slug: "ingredient-converter",
  run: () => notImplemented("ingredient-converter", "native"),
}

const tool3: ToolModule = {
  slug: "coffee-ratio",
  run: () => notImplemented("coffee-ratio", "native"),
}

const tool4: ToolModule = {
  slug: "sourdough-hydration",
  run: () => notImplemented("sourdough-hydration", "native"),
}

const tool5: ToolModule = {
  slug: "pizza-dough",
  run: () => notImplemented("pizza-dough", "native"),
}

const tool6: ToolModule = {
  slug: "brine-calculator",
  run: () => notImplemented("brine-calculator", "native"),
}

const tool7: ToolModule = {
  slug: "oven-temperature-converter",
  run: () => notImplemented("oven-temperature-converter", "native"),
}

const tool8: ToolModule = {
  slug: "cooking-time",
  run: () => notImplemented("cooking-time", "native"),
}

const tool9: ToolModule = {
  slug: "serving-planner",
  run: () => notImplemented("serving-planner", "native"),
}

const tool10: ToolModule = {
  slug: "grocery-scaler",
  run: () => notImplemented("grocery-scaler", "native"),
}

const tool11: ToolModule = {
  slug: "butter-converter",
  run: () => notImplemented("butter-converter", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "recipe-scaler": tool0,
  "baking-pan-converter": tool1,
  "ingredient-converter": tool2,
  "coffee-ratio": tool3,
  "sourdough-hydration": tool4,
  "pizza-dough": tool5,
  "brine-calculator": tool6,
  "oven-temperature-converter": tool7,
  "cooking-time": tool8,
  "serving-planner": tool9,
  "grocery-scaler": tool10,
  "butter-converter": tool11,
}
