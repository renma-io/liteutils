import { defineGeneratorTool, defineTextTool, optionNumber, optionString, round } from "./core.ts"
import type { ToolModule } from "../index.ts"

const trim = (value: number, digits = 2): string =>
  Number.isInteger(value) ? String(value) : String(round(value, digits)).replace(/\.?0+$/, "")

const scaleLine = (line: string, factor: number): string =>
  line.replace(/(-?\d+(?:[.,]\d+)?)/g, (match) => {
    const value = Number.parseFloat(match.replace(",", "."))
    if (!Number.isFinite(value)) return match
    return trim(value * factor)
  })

const scaledList = (text: string, factor: number): string =>
  text
    .split(/\r?\n/)
    .map((line) => (line.trim().length === 0 ? line : scaleLine(line, factor)))
    .join("\n")

const recipeScaler = defineTextTool(
  "recipe-scaler",
  (text, input) => {
    const from = Math.max(0.01, optionNumber(input, "fromServings", 4))
    const to = Math.max(0.01, optionNumber(input, "toServings", 6))
    const factor = to / from
    if (text.trim().length === 0) return "Add one ingredient per line, then run again."
    return [
      `Scaled ${trim(from)} → ${trim(to)} servings (×${trim(factor, 3)})`,
      "",
      scaledList(text, factor),
      "",
      "Same units, same method. Taste and adjust at the end.",
    ].join("\n")
  },
  "Scaled",
)

const panMatch = defineGeneratorTool("baking-pan-converter", (input) => {
  const shape = optionString(input, "shape", "round")
  const size = optionNumber(input, "diameter", 20)
  const depth = Math.max(0.1, optionNumber(input, "depth", 5))
  const roundArea = Math.PI * (size / 2) ** 2
  const squareArea = size ** 2
  const area = shape === "round" ? roundArea : squareArea
  const volume = area * depth
  const equivalentSquare = Math.sqrt(area)
  const equivalentRound = Math.sqrt(area / Math.PI) * 2
  return [
    `${shape === "round" ? "Round" : "Square"} pan: ${trim(size)} cm across · ${trim(depth)} cm deep`,
    `Area: ${trim(area, 1)} cm² · volume: ${trim(volume / 1000, 2)} L`,
    "",
    `Equivalent square side: ${trim(equivalentSquare, 1)} cm`,
    `Equivalent round diameter: ${trim(equivalentRound, 1)} cm`,
    "",
    "Matched by area at the same depth. If the depth changes, match the volume instead.",
  ].join("\n")
})

const DENSITY: Readonly<Record<string, number>> = {
  flour: 0.53,
  sugar: 0.85,
  butter: 0.96,
  rice: 0.85,
  cocoa: 0.42,
  water: 1,
}

const ingredientConverter = defineGeneratorTool("ingredient-converter", (input) => {
  const ingredient = optionString(input, "ingredient", "flour")
  const amount = Math.max(0, optionNumber(input, "amount", 1))
  const unit = optionString(input, "unit", "cups")
  const millilitres =
    unit === "cups" ? amount * 240 : unit === "tbsp" ? amount * 15 : unit === "tsp" ? amount * 5 : amount
  const density = DENSITY[ingredient] ?? 0.53
  const grams = millilitres * density
  const cups = millilitres / 240
  const tablespoons = millilitres / 15
  return [
    `${trim(amount)} ${unit} ${ingredient} ≈ ${trim(grams, 1)} g`,
    "",
    `Cups: ${trim(cups, 2)}`,
    `Tablespoons: ${trim(tablespoons, 2)}`,
    `Millilitres: ${trim(millilitres, 1)}`,
    "",
    "Density depends on grind and packing. Weigh once, then keep your own note.",
  ].join("\n")
})

const coffeeRatio = defineGeneratorTool("coffee-ratio", (input) => {
  const coffee = Math.max(0, optionNumber(input, "coffee", 18))
  const ratioText = optionString(input, "ratio", "1:16")
  const parts = ratioText
    .split(":")
    .map((part) => Number.parseFloat(part.trim()))
    .filter((part) => Number.isFinite(part) && part > 0)
  const ratio = parts.length === 2 ? (parts[1] ?? 16) / (parts[0] ?? 1) : 16
  const water = optionNumber(input, "water", 0)
  const waterGrams = water > 0 ? water : coffee * ratio
  const coffeeGrams = coffee > 0 ? coffee : waterGrams / ratio
  return [
    `${trim(coffeeGrams, 1)} g coffee + ${trim(waterGrams)} g water`,
    `Brew ratio 1:${trim(ratio)}`,
    "",
    `Water: ${trim(waterGrams, 1)} g ≈ ${trim(waterGrams, 0)} ml`,
    `Coffee: ${trim(coffeeGrams, 1)} g`,
    "",
    "Start at 1:16 for pour-over. Adjust finer for a shorter ratio, coarser for a longer one.",
  ].join("\n")
})

const sourdough = defineGeneratorTool("sourdough-hydration", (input) => {
  const flour = Math.max(1, optionNumber(input, "flour", 500))
  const hydration = optionNumber(input, "hydration", 75) / 100
  const starter = Math.max(0, optionNumber(input, "starter", 100))
  const starterHydration = optionNumber(input, "starterHydration", 100) / 100
  const saltPercent = optionNumber(input, "salt", 2) / 100
  const starterFlour = starter / (1 + starterHydration)
  const starterWater = starter - starterFlour
  const totalFlour = flour + starterFlour
  const addedWater = flour * hydration
  const totalWater = addedWater + starterWater
  const actualHydration = totalWater / totalFlour
  const salt = totalFlour * saltPercent
  return [
    `Flour: ${trim(totalFlour, 1)} g (${trim(flour, 1)} g + ${trim(starterFlour, 1)} g in starter)`,
    `Water: ${trim(totalWater, 1)} g (${trim(addedWater, 1)} g added + ${trim(starterWater, 1)} g in starter)`,
    `Starter: ${trim(starter, 1)} g`,
    `Salt: ${trim(salt, 1)} g`,
    `Total hydration: ${trim(actualHydration * 100, 2)}%`,
    `Dough weight: ${trim(totalFlour + totalWater + salt, 1)} g`,
    "",
    "Starter counts as both flour and water, so the total hydration is higher than the target.",
  ].join("\n")
})

const pizzaDough = defineGeneratorTool("pizza-dough", (input) => {
  const balls = Math.max(1, optionNumber(input, "balls", 4))
  const ballWeight = Math.max(50, optionNumber(input, "ballWeight", 250))
  const hydration = optionNumber(input, "hydration", 65) / 100
  const salt = optionNumber(input, "salt", 2.5) / 100
  const yeast = optionNumber(input, "yeast", 0.5) / 100
  const dough = balls * ballWeight
  const flour = dough / (1 + hydration + salt + yeast)
  return [
    `${trim(balls, 0)} balls × ${trim(ballWeight, 0)} g = ${trim(dough, 0)} g dough`,
    "",
    `Flour: ${trim(flour, 1)} g`,
    `Water: ${trim(flour * hydration, 1)} g`,
    `Salt: ${trim(flour * salt, 1)} g`,
    `Instant yeast: ${trim(flour * yeast, 1)} g`,
    "",
    "Mix, rest 30 minutes, then fold. Cold ferment 24–48 hours for a better crust.",
  ].join("\n")
})

const brine = defineGeneratorTool("brine-calculator", (input) => {
  const mode = optionString(input, "mode", "wet")
  const water = Math.max(0, optionNumber(input, "water", 1))
  const percent = optionNumber(input, "salt", 5)
  const food = Math.max(0, optionNumber(input, "food", 0))
  if (mode === "dry") {
    if (food === 0) return "Add the food weight for a dry brine."
    const salt = food * (percent / 100)
    return [
      `Dry brine: ${trim(percent, 1)}% salt by food weight`,
      `Food: ${trim(food, 1)} g`,
      `Salt: ${trim(salt, 1)} g`,
      "",
      "Weigh the salt. Dry brines are less forgiving than they look.",
    ].join("\n")
  }
  const salt = water * 1000 * (percent / 100)
  return [
    `Wet brine: ${trim(percent, 1)}% salt by water weight`,
    `Water: ${trim(water, 2)} L`,
    `Salt: ${trim(salt, 1)} g`,
    ...(food > 0 ? [`Food: ${trim(food, 1)} g`] : []),
    "",
    "Stir until dissolved. Keep the food submerged and refrigerated.",
  ].join("\n")
})

const GAS_MARKS = [
  [140, 1],
  [150, 2],
  [160, 3],
  [170, 4],
  [180, 4],
  [190, 5],
  [200, 6],
  [210, 7],
  [220, 7],
  [230, 8],
  [240, 9],
] as const

const nearestGas = (celsius: number): number => {
  let mark = 0.25
  for (const [temperature, value] of GAS_MARKS) {
    if (celsius >= temperature) mark = value
  }
  return mark
}

const ovenShift = defineGeneratorTool("oven-temperature-converter", (input) => {
  const temperature = optionNumber(input, "temperature", 180)
  const unit = optionString(input, "unit", "c")
  const celsius = unit === "f" ? ((temperature - 32) * 5) / 9 : temperature
  const fahrenheit = (celsius * 9) / 5 + 32
  return [
    `${trim(celsius, 0)} °C`,
    `${trim(fahrenheit, 0)} °F`,
    `Gas mark ${nearestGas(celsius)}`,
    `${trim(celsius - 20, 0)} °C fan`,
    "",
    "Fan ovens usually run hotter; subtract about 20 °C or check your manual.",
  ].join("\n")
})

const COOKING: Readonly<
  Record<string, { readonly label: string; readonly low: number; readonly high: number; readonly safe: number }>
> = {
  chicken: { label: "Chicken", low: 50, high: 60, safe: 74 },
  beef: { label: "Beef roast", low: 25, high: 30, safe: 63 },
  lamb: { label: "Lamb", low: 30, high: 35, safe: 63 },
  pork: { label: "Pork", low: 35, high: 40, safe: 63 },
  turkey: { label: "Turkey", low: 40, high: 45, safe: 74 },
  salmon: { label: "Salmon", low: 18, high: 22, safe: 63 },
}

const cookingTime = defineGeneratorTool("cooking-time", (input) => {
  const food = optionString(input, "food", "chicken")
  const weight = Math.max(0.1, optionNumber(input, "weight", 1.5))
  const temperature = optionNumber(input, "temperature", 200)
  const preset = COOKING[food] ?? COOKING["chicken"]
  if (preset === undefined) return "Choose a food first."
  return [
    `${preset.label}: ${trim(weight, 2)} kg at ${trim(temperature, 0)} °C`,
    `Time: ${trim(weight * preset.low, 0)}–${trim(weight * preset.high, 0)} min`,
    `Safe internal temperature: ${preset.safe} °C`,
    "",
    "Times are guidance, not a food-safety guarantee. Use a thermometer in the thickest part.",
  ].join("\n")
})

const servingPlanner = defineGeneratorTool("serving-planner", (input) => {
  const guests = Math.max(1, optionNumber(input, "guests", 12))
  const sides = Math.max(0, optionNumber(input, "sides", 2))
  const buffer = optionNumber(input, "buffer", 10) / 100
  const people = Math.ceil(guests * (1 + buffer))
  const grams = (perPerson: number) => trim((people * perPerson) / 1000, 2)
  return [
    `Plan for ${people} servings (${guests} guests + ${trim(buffer * 100, 0)}% buffer)`,
    "",
    `Protein: ${grams(180)} kg`,
    `Starch: ${grams(150)} kg`,
    `Vegetables: ${grams(200)} kg`,
    ...Array.from({ length: sides }, (_, index) => `Side ${index + 1}: ${grams(150)} kg`),
    `Sauce: ${trim(people * 60, 0)} ml`,
    `Bread: ${grams(60)} kg`,
    "",
    "A shopping estimate, not a menu. Adjust for appetite and leftovers.",
  ].join("\n")
})

const groceryScaler = defineTextTool(
  "grocery-scaler",
  (text, input) => {
    const factor = Math.max(0.01, optionNumber(input, "factor", 2))
    if (text.trim().length === 0) return "Add the shopping list first."
    return [
      `Shopping list × ${trim(factor, 2)}`,
      "",
      scaledList(text, factor),
      "",
      "Round up to the pack size you can actually buy.",
    ].join("\n")
  },
  "Scaled",
)

const butterConverter = defineGeneratorTool("butter-converter", (input) => {
  const amount = Math.max(0, optionNumber(input, "amount", 1))
  const unit = optionString(input, "unit", "sticks")
  const grams =
    unit === "sticks" ? amount * 113 : unit === "cups" ? amount * 227 : unit === "tbsp" ? amount * 14.2 : amount
  return [
    `${trim(grams, 1)} g butter`,
    `US sticks: ${trim(grams / 113, 2)}`,
    `Cups: ${trim(grams / 227, 2)}`,
    `Tablespoons: ${trim(grams / 14.2, 1)}`,
    "",
    "US butter: 1 stick = 113 g = 8 tbsp. Australian sticks are heavier.",
  ].join("\n")
})

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "recipe-scaler": recipeScaler,
  "baking-pan-converter": panMatch,
  "ingredient-converter": ingredientConverter,
  "coffee-ratio": coffeeRatio,
  "sourdough-hydration": sourdough,
  "pizza-dough": pizzaDough,
  "brine-calculator": brine,
  "oven-temperature-converter": ovenShift,
  "cooking-time": cookingTime,
  "serving-planner": servingPlanner,
  "grocery-scaler": groceryScaler,
  "butter-converter": butterConverter,
}
