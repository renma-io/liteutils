import { F, defineMeta } from "@liteutils/toolkit"

const DICE_OPTIONS = [
  ["d4", "d4"],
  ["d6", "d6"],
  ["d8", "d8"],
  ["d10", "d10"],
  ["d12", "d12"],
  ["d20", "d20"],
  ["d100", "d100"],
  ["coin", "Coin flip"],
] as const

export const meta = defineMeta({
  id: "random-generator",
  kind: "compute",
  layout: "hero",
  icon: "dice",
  output: "text",
  nondeterministic: true,
  accepts: [],
  fields: {
    mode: F.choice(
      "Mode",
      "dice",
      [
        ["dice", "Dice and coins"],
        ["number", "Numbers"],
        ["color", "Colors"],
        ["name", "Names"],
      ],
      { control: "select" },
    ),
    dice: F.choice("Die", "d6", DICE_OPTIONS, { visibleWhen: { field: "mode", is: ["dice"] } }),
    count: F.number("How many", 6, {
      min: 1,
      max: 100,
      step: 1,
      hint: "Draws are independent unless Unique is on.",
    }),
    unique: F.toggle("Unique results", false, {
      visibleWhen: { field: "mode", is: ["dice", "number", "name"] },
      hint: "When there are not enough possible values, the tool returns a notice instead of repeating.",
    }),
    min: F.number("Minimum", 1, {
      visibleWhen: { field: "mode", is: ["number"] },
      step: 1,
    }),
    max: F.number("Maximum", 100, {
      visibleWhen: { field: "mode", is: ["number"] },
      step: 1,
    }),
    colorFormat: F.choice(
      "Color format",
      "hex",
      [
        ["hex", "Hex"],
        ["rgb", "RGB"],
      ],
      { visibleWhen: { field: "mode", is: ["color"] } },
    ),
    nameStyle: F.choice(
      "Name style",
      "person",
      [
        ["person", "People"],
        ["project", "Project names"],
      ],
      { visibleWhen: { field: "mode", is: ["name"] } },
    ),
  },
  presets: [
    {
      slug: "dice-roller",
      name: "Dice Roller & Coin Flip",
      description:
        "Roll d4, d6, d8, d10, d12, d20 or d100 dice, or flip coins, with a secure local random source.",
      category: "utilities",
      alsoIn: [],
      keywords: ["dice roller", "coin flip", "d20", "roll dice", "random dice"],
      defaults: { mode: "dice", dice: "d6", count: 6, unique: false },
      locked: { mode: "dice" },
      copy: {
        example: "6d6 → six independent rolls with a total",
        howTo: [
          "Pick a die or a coin flip",
          "Set how many draws you need",
          "Roll, then read the list and the totals",
        ],
        faq: [
          {
            q: "Is the roll fair?",
            a: "Every face is drawn with rejection sampling over the browser's crypto-backed random source, so no face is favoured by a modulo remainder.",
          },
          {
            q: "Can I roll several different dice?",
            a: "One page runs one die type at a time. Roll the d20, change the die to d6 and roll again; each run is independent.",
          },
        ],
      },
    },
    {
      slug: "random-color",
      name: "Random Color Generator",
      description:
        "Draw random colors as hex or RGB values, with a swatch palette and a copyable list for design work.",
      category: "utilities",
      alsoIn: [],
      keywords: ["random color", "color generator", "hex color", "palette generator"],
      defaults: { mode: "color", count: 8, colorFormat: "hex" },
      locked: { mode: "color" },
      copy: {
        example: "8 colors → eight swatches and #A1B2C3-style values",
        howTo: [
          "Choose how many colors and whether you want hex or RGB",
          "Generate a fresh palette",
          "Copy the values or save the swatches to the Desk",
        ],
        faq: [
          {
            q: "Are the colors equally likely?",
            a: "Yes. Each 24-bit RGB value is drawn uniformly, and no color is filtered by brightness or saturation after the draw.",
          },
          {
            q: "Can I get the same palette again?",
            a: "The source is nondeterministic by design. A reload or another run gives a new palette; copy or save the one you want to keep.",
          },
        ],
      },
    },
    {
      slug: "random-name",
      name: "Random Name Generator",
      description:
        "Generate people names or project names from curated word lists, with unique draws when you need them.",
      category: "utilities",
      alsoIn: [],
      keywords: ["random name", "name generator", "character names", "project names"],
      defaults: { mode: "name", nameStyle: "person", count: 8, unique: true },
      locked: { mode: "name" },
      copy: {
        example: "8 people → Ada Hopper, Grace Turing, …",
        howTo: [
          "Choose people or project names",
          "Set how many and turn Unique on for no repeats",
          "Generate, then copy the list",
        ],
        faq: [
          {
            q: "Where do the names come from?",
            a: "A small built-in list of given names, family names, adjectives and nouns. No name list is downloaded and nothing is sent anywhere.",
          },
          {
            q: "Are generated names real people?",
            a: "The combinations are fictional. Any resemblance to a real person is coincidental, so check names before using them in a published work.",
          },
        ],
      },
    },
    {
      slug: "random-number",
      name: "Random Number Generator",
      description:
        "Draw whole numbers inside an inclusive range, with independent or unique results and no modulo bias.",
      category: "utilities",
      alsoIn: [],
      keywords: ["random number", "number generator", "random integer", "lottery numbers"],
      defaults: { mode: "number", min: 1, max: 100, count: 10, unique: true },
      locked: { mode: "number" },
      copy: {
        example: "1–100, 10 unique → ten distinct whole numbers",
        howTo: [
          "Enter the lowest and highest whole numbers",
          "Set the count and choose unique results if needed",
          "Generate, then copy the numbers",
        ],
        faq: [
          {
            q: "Is the range inclusive?",
            a: "Yes. With a minimum of 1 and a maximum of 100, both 1 and 100 can be drawn.",
          },
          {
            q: "Why does Unique refuse a large count?",
            a: "If you ask for more distinct numbers than the range contains, the request is impossible. The tool returns a notice instead of repeating values.",
          },
        ],
      },
    },
  ],
})
