import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type RandomValues = ValuesOf<typeof meta.fields>

const TWO32 = 0x1_0000_0000
const TWO53 = Number.MAX_SAFE_INTEGER + 1

const draw53 = (random: () => number): number => {
  const high = Math.min(0xffff_ffff, Math.max(0, Math.floor(random() * TWO32)))
  const low = Math.min(0xffff_ffff, Math.max(0, Math.floor(random() * TWO32)))
  return high * 0x20_0000 + (low >>> 11)
}

/** Uniform integer in [0, maxExclusive), with rejection instead of modulo bias. */
export const randomBelow = (maxExclusive: number, random: () => number): number => {
  const max = Math.trunc(maxExclusive)
  if (!Number.isInteger(max) || max < 1 || max > TWO53) {
    throw new Error("The random range must be a whole number between 1 and 2^53.")
  }
  if (max === 1) return 0
  const limit = Math.floor(TWO53 / max) * max
  for (;;) {
    const value = draw53(random)
    if (value < limit) return value % max
  }
}

const drawUnique = (count: number, range: number, random: () => number): ReadonlyArray<number> => {
  if (range <= 100_000) {
    const pool = Array.from({ length: range }, (_, index) => index)
    for (let index = 0; index < count; index += 1) {
      const swap = index + randomBelow(range - index, random)
      const current = pool[index] ?? index
      pool[index] = pool[swap] ?? swap
      pool[swap] = current
    }
    return pool.slice(0, count)
  }
  const seen = new Set<number>()
  const result: Array<number> = []
  let collisions = 0
  while (result.length < count) {
    const value = randomBelow(range, random)
    if (!seen.has(value)) {
      seen.add(value)
      result.push(value)
      continue
    }
    collisions += 1
    if (collisions < 500) continue
    // A stuck source should still finish; walk forward from the last draw.
    for (let step = 0; step < range && result.length < count; step += 1) {
      const probe = (value + step) % range
      if (!seen.has(probe)) {
        seen.add(probe)
        result.push(probe)
      }
    }
    collisions = 0
  }
  return result
}

const clampCount = (value: number): number => Math.min(100, Math.max(1, Math.trunc(value)))

const errorResult = (title: string, body: string): Result => ({
  blocks: [B.notice("error", title, body)],
})

const diceSides = (value: string): number => {
  switch (value) {
    case "d4":
      return 4
    case "d6":
      return 6
    case "d8":
      return 8
    case "d10":
      return 10
    case "d12":
      return 12
    case "d20":
      return 20
    case "d100":
      return 100
    case "coin":
      return 2
  }
  return 6
}

const dice = (values: RandomValues, random: () => number): Result => {
  const sides = diceSides(values.dice)
  const count = clampCount(values.count)
  if (values.unique && count > sides) {
    return errorResult(
      "Not enough faces.",
      `A coin or d${sides} has only ${sides} distinct face${sides === 1 ? "" : "s"}; lower the count or turn Unique off.`,
    )
  }
  const rolls = values.unique
    ? drawUnique(count, sides, random).map((value) => value + 1)
    : Array.from({ length: count }, () => randomBelow(sides, random) + 1)
  const coin = values.dice === "coin"
  const labels = rolls.map((roll) => (coin ? (roll === 1 ? "Heads" : "Tails") : String(roll)))
  if (coin) {
    const heads = labels.filter((label) => label === "Heads").length
    const tails = labels.length - heads
    return {
      primaryText: labels.join("\n"),
      blocks: [
        B.list(labels.map((label, index) => ({ primary: label, secondary: `Flip ${index + 1}` }))),
        B.stats([
          ["Flips", String(labels.length)],
          ["Heads", String(heads)],
          ["Tails", String(tails)],
          ["Random source", "Browser crypto"],
        ]),
      ],
    }
  }
  const total = rolls.reduce((sum, value) => sum + value, 0)
  return {
    primaryText: labels.join(", "),
    blocks: [
      B.list(
        rolls.map((roll, index) => ({
          primary: String(roll),
          secondary: `Roll ${index + 1} of ${count} · d${sides}`,
        })),
      ),
      B.stats([
        ["Dice", `${count}d${sides}`],
        ["Total", String(total)],
        ["Lowest", String(Math.min(...rolls))],
        ["Highest", String(Math.max(...rolls))],
        ["Random source", "Browser crypto"],
      ]),
    ],
  }
}

const number = (values: RandomValues, random: () => number): Result => {
  const min = Math.trunc(values.min)
  const max = Math.trunc(values.max)
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    return errorResult(
      "Use safe whole numbers.",
      "Both ends of the range must be whole numbers inside JavaScript's safe integer range.",
    )
  }
  if (min > max) {
    return errorResult(
      "The range is backwards.",
      "The minimum must not be greater than the maximum.",
    )
  }
  const range = max - min + 1
  if (range > TWO53) {
    return errorResult(
      "The range is too wide.",
      "Choose a range of at most 2^53 values so every draw can stay exact.",
    )
  }
  const count = clampCount(values.count)
  if (values.unique && count > range) {
    return errorResult(
      "Not enough distinct numbers.",
      `The inclusive range ${min}–${max} has ${range} value${range === 1 ? "" : "s"}; lower the count or turn Unique off.`,
    )
  }
  const numbers = values.unique
    ? drawUnique(count, range, random).map((value) => value + min)
    : Array.from({ length: count }, () => min + randomBelow(range, random))
  const sum = numbers.reduce((total, value) => total + BigInt(value), 0n)
  const mean = Number(sum) / count
  return {
    primaryText: numbers.join("\n"),
    blocks: [
      B.list(
        numbers.map((value, index) => ({
          primary: value.toLocaleString("en-US"),
          secondary: `Draw ${index + 1} of ${count}`,
        })),
      ),
      B.stats([
        ["Range", `${min.toLocaleString("en-US")} – ${max.toLocaleString("en-US")}`],
        ["Lowest", Math.min(...numbers).toLocaleString("en-US")],
        ["Highest", Math.max(...numbers).toLocaleString("en-US")],
        ["Mean", mean.toLocaleString("en-US", { maximumFractionDigits: 2 })],
        ["Random source", "Browser crypto"],
      ]),
    ],
  }
}

const color = (values: RandomValues, random: () => number): Result => {
  const count = clampCount(values.count)
  const colors = Array.from({ length: count }, () => {
    const value = randomBelow(0x1_000_000, random)
    const r = (value >> 16) & 0xff
    const g = (value >> 8) & 0xff
    const b = value & 0xff
    const hex = `#${value.toString(16).padStart(6, "0").toUpperCase()}`
    return { hex, rgb: `rgb(${r}, ${g}, ${b})`, value }
  })
  const text = colors
    .map((entry) => (values.colorFormat === "rgb" ? entry.rgb : entry.hex))
    .join("\n")
  return {
    primaryText: text,
    blocks: [
      B.swatches(
        colors.map((entry, index) => ({
          value: entry.hex,
          label: `Color ${index + 1}`,
        })),
      ),
      B.table(
        ["#", "Hex", "RGB"],
        colors.map((entry, index) => [String(index + 1), entry.hex, entry.rgb]),
        { title: "Color values", csvName: "colors.csv" },
      ),
      B.stats([
        ["Colors", String(count)],
        ["Format", values.colorFormat.toUpperCase()],
        ["Random source", "Browser crypto"],
      ]),
    ],
  }
}

const GIVEN = [
  "Ada",
  "Grace",
  "Alan",
  "Katherine",
  "Linus",
  "Margaret",
  "Dennis",
  "Barbara",
  "Ken",
  "Frances",
  "Edsger",
  "Radia",
  "Tim",
  "Anita",
  "Donald",
  "Shafi",
  "Vint",
  "Mary",
  "Niklaus",
  "Evelyn",
] as const
const FAMILY = [
  "Lovelace",
  "Hopper",
  "Turing",
  "Johnson",
  "Torvalds",
  "Hamilton",
  "Ritchie",
  "Liskov",
  "Thompson",
  "Allen",
  "Dijkstra",
  "Perlman",
  "Berners-Lee",
  "Borg",
  "Knuth",
  "Goldwasser",
  "Cerf",
  "Keller",
  "Wirth",
  "Boyd",
] as const
const ADJECTIVES = [
  "Quiet",
  "Bright",
  "Amber",
  "North",
  "Paper",
  "Copper",
  "Hidden",
  "Open",
  "Little",
  "Swift",
  "Golden",
  "Green",
  "Silver",
  "Warm",
  "Clear",
  "Blue",
] as const
const NOUNS = [
  "Harbor",
  "Field",
  "Studio",
  "Bridge",
  "Garden",
  "Signal",
  "Ledger",
  "Compass",
  "Meadow",
  "Lantern",
  "Atlas",
  "River",
  "Workshop",
  "Window",
  "Orchard",
  "Notebook",
] as const

const name = (values: RandomValues, random: () => number): Result => {
  const count = clampCount(values.count)
  const people = values.nameStyle === "person"
  const range = people ? GIVEN.length * FAMILY.length : ADJECTIVES.length * NOUNS.length
  if (values.unique && count > range) {
    return errorResult(
      "Not enough name combinations.",
      `This list can make ${range} distinct names; lower the count or turn Unique off.`,
    )
  }
  const drawOne = (): string => {
    const first = people
      ? GIVEN[randomBelow(GIVEN.length, random)]
      : ADJECTIVES[randomBelow(ADJECTIVES.length, random)]
    const second = people
      ? FAMILY[randomBelow(FAMILY.length, random)]
      : NOUNS[randomBelow(NOUNS.length, random)]
    return `${first ?? ""} ${second ?? ""}`
  }
  let names: Array<string>
  if (values.unique) {
    const pool = people
      ? GIVEN.flatMap((given) => FAMILY.map((family) => `${given} ${family}`))
      : ADJECTIVES.flatMap((adjective) => NOUNS.map((noun) => `${adjective} ${noun}`))
    for (let index = 0; index < count; index += 1) {
      const swap = index + randomBelow(pool.length - index, random)
      const current = pool[index] ?? ""
      pool[index] = pool[swap] ?? ""
      pool[swap] = current
    }
    names = pool.slice(0, count)
  } else {
    names = Array.from({ length: count }, drawOne)
  }
  return {
    primaryText: names.join("\n"),
    blocks: [
      B.list(names.map((entry) => ({ primary: entry }))),
      B.stats([
        ["Names", String(count)],
        ["Style", people ? "People" : "Projects"],
        ["Unique", values.unique ? "Yes" : "No"],
        ["Random source", "Browser crypto"],
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    switch (values.mode) {
      case "dice":
        return dice(values, ctx.random)
      case "number":
        return number(values, ctx.random)
      case "color":
        return color(values, ctx.random)
      case "name":
        return name(values, ctx.random)
    }
  },
})
