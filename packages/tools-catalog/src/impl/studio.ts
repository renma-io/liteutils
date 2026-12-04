import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "color-tools",
  run: () => notImplemented("color-tools", "native"),
}

const tool1: ToolModule = {
  slug: "contrast-checker",
  run: () => notImplemented("contrast-checker", "native"),
}

const tool2: ToolModule = {
  slug: "palette-generator",
  run: () => notImplemented("palette-generator", "native"),
}

const tool3: ToolModule = {
  slug: "gradient-generator",
  run: () => notImplemented("gradient-generator", "native"),
}

const tool4: ToolModule = {
  slug: "css-shadow",
  run: () => notImplemented("css-shadow", "native"),
}

const tool5: ToolModule = {
  slug: "border-radius",
  run: () => notImplemented("border-radius", "native"),
}

const tool6: ToolModule = {
  slug: "type-scale",
  run: () => notImplemented("type-scale", "native"),
}

const tool7: ToolModule = {
  slug: "px-to-rem",
  run: () => notImplemented("px-to-rem", "native"),
}

const tool8: ToolModule = {
  slug: "svg-optimizer",
  run: () => notImplemented("svg-optimizer", "native"),
}

const tool9: ToolModule = {
  slug: "svg-to-png",
  run: () => notImplemented("svg-to-png", "native"),
}

const tool10: ToolModule = {
  slug: "css-pattern-generator",
  run: () => notImplemented("css-pattern-generator", "native"),
}

const tool11: ToolModule = {
  slug: "color-blindness-simulator",
  run: () => notImplemented("color-blindness-simulator", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "color-tools": tool0,
  "contrast-checker": tool1,
  "palette-generator": tool2,
  "gradient-generator": tool3,
  "css-shadow": tool4,
  "border-radius": tool5,
  "type-scale": tool6,
  "px-to-rem": tool7,
  "svg-optimizer": tool8,
  "svg-to-png": tool9,
  "css-pattern-generator": tool10,
  "color-blindness-simulator": tool11,
}
