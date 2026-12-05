import { describe, expect, it } from "vitest"
import { createToolSearch, type SearchEntry } from "./ranking.ts"

const COUNT = 700
const BUDGET_MS = 5

/**
 * 700 entries that all match the benchmark query, so the measurement includes
 * a full index scan, the typo pass and a sort of every result. The fields are
 * the subset the ranker reads; no catalog globals or synthetic UI metadata.
 */
const entries: ReadonlyArray<SearchEntry> = Array.from({ length: COUNT }, (_, index) => ({
  slug: `synthetic-${String(index).padStart(3, "0")}`,
  name: `Synthetic Tool ${index}`,
  description: `Catalog entry ${index} used to measure local search throughput.`,
  category: "files",
  alsoIn: [],
  keywords: ["benchmark", "compress", "password", "local", "catalog"],
  featured: index % 17 === 0,
}))

const rank = createToolSearch(entries)

describe("search benchmark", () => {
  it("answers a query over 700 synthetic entries under 5 ms", () => {
    expect(entries).toHaveLength(700)

    let sink = 0
    const queriesPerBatch = 20
    const warmupBatches = 10
    const sampleBatches = 15

    // Warm the JIT and code paths before timing. Batch timings amortise the
    // timer resolution and stop a single scheduler hiccup moving the median.
    for (let batch = 0; batch < warmupBatches; batch += 1) {
      for (let query = 0; query < queriesPerBatch; query += 1) {
        sink += rank("passwod", 14).length
      }
    }

    const samples: Array<number> = []
    for (let batch = 0; batch < sampleBatches; batch += 1) {
      const start = performance.now()
      for (let query = 0; query < queriesPerBatch; query += 1) {
        sink += rank("passwod", 14).length
      }
      samples.push((performance.now() - start) / queriesPerBatch)
    }

    samples.sort((a, b) => a - b)
    const median = samples[Math.floor(samples.length / 2)] ?? Number.POSITIVE_INFINITY
    const p95 =
      samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] ??
      Number.POSITIVE_INFINITY

    console.info(
      `[search benchmark] ${COUNT} entries: median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms (budget ${BUDGET_MS} ms)`,
    )

    // Keep the measured work observable so the optimiser cannot discard it.
    expect(sink).toBeGreaterThan(0)
    expect(median).toBeLessThan(BUDGET_MS)
  })
})
