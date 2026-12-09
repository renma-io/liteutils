import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  HISTORY_LIMIT,
  keyLabel,
  modifierList,
  shortcutText,
  summaryText,
  type KeyInfo,
} from "./keyboard.ts"

const info = (overrides: Partial<KeyInfo> = {}): KeyInfo => ({
  key: "k",
  code: "KeyK",
  shift: false,
  ctrl: false,
  alt: false,
  meta: false,
  repeat: false,
  ...overrides,
})

describe("keyboard-tester", () => {
  it("labels the keys that have no visible character", () => {
    expect(keyLabel(" ")).toBe("Space")
    expect(keyLabel("\t")).toBe("Tab")
    expect(keyLabel("\n")).toBe("Enter")
    expect(keyLabel("K")).toBe("K")
    expect(keyLabel("")).toBe("Unidentified")
  })

  it("lists modifiers in a stable order and formats a shortcut", () => {
    expect(modifierList(info({ ctrl: true, shift: true }))).toEqual(["Ctrl", "Shift"])
    expect(modifierList(info())).toEqual([])
    expect(shortcutText(info({ ctrl: true, shift: true, key: "K" }))).toBe("Ctrl + Shift + K")
    expect(shortcutText(info({ key: " " }))).toBe("Space")
  })

  it("includes the physical code and repeat flag in the summary", () => {
    expect(summaryText(info({ ctrl: true, repeat: true }))).toBe("Ctrl + k · code KeyK · repeat")
    expect(summaryText(info())).toBe("k · code KeyK")
    expect(HISTORY_LIMIT).toBe(8)
  })

  it("is a non-chainable workspace with complete copy", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.fields).toEqual({})
    expect(typeof definition.component).toBe("function")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "keyboard-tester",
      name: "Keyboard Inspector",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
