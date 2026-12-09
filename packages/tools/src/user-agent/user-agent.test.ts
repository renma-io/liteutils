import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { parseUserAgent } from "../_shared/agent.ts"

const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("user-agent", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks).label).toBe("Browser")
    expect(result.primaryText).toContain("Browser:")
  })

  it("parses Chrome, Safari, Firefox and a bot", () => {
    expect(parseUserAgent(CHROME_WINDOWS)).toMatchObject({
      browser: "Chrome",
      version: "131.0.0.0",
      engine: "Blink",
      os: "Windows 10/11",
      device: "Desktop",
      bot: false,
    })
    expect(parseUserAgent(SAFARI_IPHONE)).toMatchObject({
      browser: "Safari",
      version: "17.5",
      engine: "WebKit",
      os: "iOS 17.5",
      device: "Mobile",
      bot: false,
    })
    expect(parseUserAgent(FIREFOX_LINUX)).toMatchObject({
      browser: "Firefox",
      version: "128.0",
      engine: "Gecko",
      os: "Linux",
      device: "Desktop",
    })
    expect(parseUserAgent(GOOGLEBOT)).toMatchObject({
      browser: "Googlebot",
      version: "2.1",
      device: "Bot",
      bot: true,
    })
    expect(parseUserAgent("").browser).toBe("Unknown")
  })

  it("parses a pasted string without showing this device's details", () => {
    const result = computeWith(definition, { agent: FIREFOX_LINUX })
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Browser",
      value: "Firefox 128.0",
      caption: "Linux · Desktop",
    })
    expect(statsOf(result.blocks).items.map((item) => item.label)).toEqual([
      "Engine",
      "Operating system",
      "Device",
      "Bot",
    ])
    expect(result.primaryText).not.toContain("Language:")
  })

  it("can hide the extra current-browser settings", () => {
    const hidden = computeWith(definition, { showDetails: false })
    expect(statsOf(hidden.blocks).items.map((item) => item.label)).toEqual([
      "Engine",
      "Operating system",
      "Device",
      "Bot",
    ])
    const shown = computeWith(definition, { showDetails: true })
    expect(statsOf(shown.blocks).items.map((item) => item.label)).toContain("Timezone")
  })

  it("returns a notice for a string that is not a user agent", () => {
    const result = computeWith(definition, { agent: "hello" })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That does not look like a user-agent string.",
    })
  })

  it("is non-prerendered, local and chainable text", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.nondeterministic).toBe(true)
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "user-agent",
      name: "User-Agent Inspector",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
