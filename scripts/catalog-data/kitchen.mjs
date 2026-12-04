import {
  numberField,
  options,
  selectField,
  textField,
} from "./_helpers.mjs"

export default {
  "recipe-scaler": {
    inputMode: "text",
    fields: [
      numberField("fromServings", "From servings", 4, { min: 1, step: 1 }),
      numberField("toServings", "To servings", 6, { min: 1, step: 1 }),
    ],
    exampleInput: {
      fromServings: "4",
      toServings: "6",
      text: "200g flour\n400g tomatoes\n1 tsp salt",
    },
    featured: true,
  },
  "baking-pan-converter": {
    fields: [
      selectField("shape", "Pan shape", "round", options(["round", "Round"], ["square", "Square"])),
      numberField("diameter", "Diameter or side", 20, { min: 1, step: 0.5, unit: "cm" }),
      numberField("depth", "Depth", 5, { min: 0.5, step: 0.5, unit: "cm" }),
    ],
    exampleInput: { shape: "round", diameter: "20", depth: "5" },
  },
  "ingredient-converter": {
    fields: [
      selectField(
        "ingredient",
        "Ingredient",
        "flour",
        options(
          ["flour", "All-purpose flour"],
          ["sugar", "Granulated sugar"],
          ["butter", "Butter"],
          ["rice", "Rice"],
          ["cocoa", "Cocoa powder"],
          ["water", "Water"],
        ),
      ),
      numberField("amount", "Amount", 1, { min: 0, step: 0.25 }),
      selectField(
        "unit",
        "Unit",
        "cups",
        options(["cups", "Cups"], ["tbsp", "Tablespoons"], ["tsp", "Teaspoons"], ["ml", "Millilitres"]),
      ),
    ],
    exampleInput: { ingredient: "flour", amount: "1", unit: "cups" },
  },
  "coffee-ratio": {
    fields: [
      numberField("coffee", "Coffee", 18, { min: 0, step: 0.5, unit: "g" }),
      textField("ratio", "Ratio", "1:16", { hint: "Coffee : water. 1:16 is a good pour-over start." }),
      numberField("water", "Water (optional)", 0, { min: 0, step: 1, unit: "g" }),
    ],
    exampleInput: { coffee: "18", ratio: "1:16", water: "0" },
  },
  "sourdough-hydration": {
    fields: [
      numberField("flour", "Flour", 500, { min: 1, step: 1, unit: "g" }),
      numberField("hydration", "Target hydration", 75, { min: 1, max: 120, step: 1, unit: "%" }),
      numberField("starter", "Starter", 100, { min: 0, step: 1, unit: "g" }),
      numberField("starterHydration", "Starter hydration", 100, { min: 1, max: 200, step: 1, unit: "%" }),
      numberField("salt", "Salt", 2, { min: 0, max: 10, step: 0.1, unit: "%" }),
    ],
    exampleInput: {
      flour: "500",
      hydration: "75",
      starter: "100",
      starterHydration: "100",
      salt: "2",
    },
  },
  "pizza-dough": {
    fields: [
      numberField("balls", "Dough balls", 4, { min: 1, step: 1 }),
      numberField("ballWeight", "Weight per ball", 250, { min: 50, step: 5, unit: "g" }),
      numberField("hydration", "Hydration", 65, { min: 40, max: 100, step: 1, unit: "%" }),
      numberField("salt", "Salt", 2.5, { min: 0, max: 8, step: 0.1, unit: "%" }),
      numberField("yeast", "Instant yeast", 0.5, { min: 0, max: 3, step: 0.1, unit: "%" }),
    ],
    exampleInput: { balls: "4", ballWeight: "250", hydration: "65", salt: "2.5", yeast: "0.5" },
  },
  "brine-calculator": {
    fields: [
      selectField("mode", "Brine type", "wet", options(["wet", "Wet brine"], ["dry", "Dry brine"])),
      numberField("water", "Water", 1, { min: 0, step: 0.1, unit: "L" }),
      numberField("salt", "Salt", 5, { min: 0.1, max: 30, step: 0.1, unit: "%" }),
      numberField("food", "Food weight", 0, { min: 0, step: 10, unit: "g" }),
    ],
    exampleInput: { mode: "wet", water: "1", salt: "5", food: "0" },
  },
  "oven-temperature-converter": {
    fields: [
      numberField("temperature", "Temperature", 180, { step: 1 }),
      selectField("unit", "Unit", "c", options(["c", "Celsius"], ["f", "Fahrenheit"])),
    ],
    exampleInput: { temperature: "180", unit: "c" },
  },
  "cooking-time": {
    fields: [
      selectField(
        "food",
        "Food",
        "chicken",
        options(
          ["chicken", "Chicken"],
          ["beef", "Beef roast"],
          ["lamb", "Lamb"],
          ["pork", "Pork"],
          ["turkey", "Turkey"],
          ["salmon", "Salmon"],
        ),
      ),
      numberField("weight", "Weight", 1.5, { min: 0.1, step: 0.1, unit: "kg" }),
      numberField("temperature", "Oven", 200, { min: 80, max: 250, step: 5, unit: "°C" }),
    ],
    exampleInput: { food: "chicken", weight: "1.5", temperature: "200" },
  },
  "serving-planner": {
    fields: [
      numberField("guests", "Guests", 12, { min: 1, step: 1 }),
      numberField("sides", "Sides", 2, { min: 0, step: 1 }),
      numberField("buffer", "Buffer", 10, { min: 0, max: 50, step: 1, unit: "%" }),
    ],
    exampleInput: { guests: "12", sides: "2", buffer: "10" },
  },
  "grocery-scaler": {
    inputMode: "text",
    fields: [
      numberField("factor", "Scale factor", 2, { min: 0.1, step: 0.1 }),
    ],
    exampleInput: {
      factor: "2",
      text: "2 onions\n500g mince\n1 tin tomatoes\n2 tbsp olive oil",
    },
  },
  "butter-converter": {
    fields: [
      numberField("amount", "Amount", 1, { min: 0, step: 0.25 }),
      selectField(
        "unit",
        "Unit",
        "sticks",
        options(["sticks", "US sticks"], ["cups", "Cups"], ["grams", "Grams"], ["tbsp", "Tablespoons"]),
      ),
    ],
    exampleInput: { amount: "1", unit: "sticks" },
  },
}
