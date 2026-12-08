import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  advancePomodoro,
  clockText,
  formatStatus,
  initialPomodoro,
  tickCountdown,
} from "./timer.ts"

const decodePreset = (slug: string): Record<string, unknown> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`missing preset ${slug}`)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults, preset.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("timer", () => {
  it("covers the three inventory rows as a live workspace", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "timer",
      "pomodoro-timer",
      "stopwatch",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Countdown Timer",
      "Pomodoro Timer",
      "Stopwatch",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual([
      "timer",
      "pomodoro",
      "stopwatch",
    ])
    expect("accepts" in meta).toBe(false)
    expect("produces" in meta).toBe(false)
    expect(definition.batch).toBeUndefined()
    expect(definition.component).toBeTypeOf("function")
    for (const preset of meta.presets) {
      expect(preset.category).toBe("utilities")
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("decodes every preset's defaults", () => {
    expect(decodePreset("timer")).toMatchObject({
      mode: "timer",
      duration: 300,
      sound: true,
    })
    expect(decodePreset("pomodoro-timer")).toMatchObject({
      mode: "pomodoro",
      duration: 1_500,
      breakDuration: 300,
      sessions: 4,
    })
    expect(decodePreset("stopwatch")).toMatchObject({ mode: "stopwatch", sound: false })
  })

  it("formats clock values", () => {
    expect(clockText(0)).toBe("00:00")
    expect(clockText(9)).toBe("00:09")
    expect(clockText(60)).toBe("01:00")
    expect(clockText(3_599)).toBe("59:59")
    expect(clockText(3_600)).toBe("1:00:00")
    expect(clockText(3_661)).toBe("1:01:01")
    expect(clockText(-5)).toBe("00:00")
    expect(tickCountdown(2)).toBe(1)
    expect(tickCountdown(0)).toBe(0)
    expect(tickCountdown(-1)).toBe(0)
  })

  it("advances focus and break blocks and stops after the requested sessions", () => {
    let state = { ...initialPomodoro(25), running: true }
    state = advancePomodoro({ ...state, remaining: 2 }, 25, 5, 2)
    expect(state).toMatchObject({ phase: "focus", remaining: 1, completed: 0, running: true })
    state = advancePomodoro(state, 25, 5, 2)
    expect(state).toEqual({ phase: "break", remaining: 5, completed: 1, running: true })
    state = advancePomodoro({ ...state, remaining: 1 }, 25, 5, 2)
    expect(state).toEqual({ phase: "focus", remaining: 25, completed: 1, running: true })
    state = advancePomodoro({ ...state, remaining: 1 }, 25, 5, 2)
    expect(state).toEqual({ phase: "done", remaining: 0, completed: 2, running: false })
    expect(advancePomodoro(state, 25, 5, 2)).toBe(state)
  })

  it("describes the Pomodoro phase and completion", () => {
    expect(formatStatus(initialPomodoro(1_500), 300, 4)).toBe(
      "Focus · 25:00 · 0 of 4 done · paused",
    )
    expect(
      formatStatus({ phase: "break", remaining: 300, completed: 1, running: true }, 300, 4),
    ).toBe("Break · 05:00 · 1 of 4 done")
    expect(
      formatStatus({ phase: "done", remaining: 0, completed: 4, running: false }, 300, 4),
    ).toBe("Complete · 4 of 4 focus sessions")
  })

  it("maps the legacy options with safe bounds", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("timer has no legacyOptions")
    expect(legacy({}, "timer")).toEqual({
      mode: "timer",
      duration: 300,
      breakDuration: 300,
      sessions: 4,
      sound: true,
    })
    expect(
      legacy(
        {
          mode: "pomodoro",
          duration: "999999",
          breakDuration: "0",
          sessions: "999",
          sound: "off",
        },
        "pomodoro-timer",
      ),
    ).toEqual({
      mode: "pomodoro",
      duration: 86_400,
      breakDuration: 1,
      sessions: 24,
      sound: false,
    })
  })
})
