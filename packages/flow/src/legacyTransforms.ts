/**
 * The frozen v1 transform operations and the presets that replace them
 * (CONTRACTS §11.5 rule 5). Every current operation has a ported target since
 * Phase 4.5; a mapping is still used only when the target preset is in the
 * index as a non-legacy entry. The frozen `applyTransform` copy in apps/web is
 * now only a defensive fallback for malformed v2 steps and is deleted with the
 * old pages in Phase 6.9.
 */
export interface LegacyTransformTarget {
  readonly tool: string
  readonly values: (options: Readonly<Record<string, unknown>>) => Record<string, unknown>
}

const text = (options: Readonly<Record<string, unknown>>, key: string): string => {
  const value = options[key]
  return typeof value === "string" ? value : ""
}

export const LEGACY_TRANSFORM_TARGETS: Readonly<Record<string, LegacyTransformTarget>> = {
  trim: {
    tool: "text-cleaner",
    values: () => ({ operation: "trim" }),
  },
  uppercase: {
    tool: "case-converter",
    values: () => ({ mode: "upper" }),
  },
  lowercase: {
    tool: "case-converter",
    values: () => ({ mode: "lower" }),
  },
  "collapse-spaces": {
    tool: "text-cleaner",
    values: () => ({ operation: "collapse-spaces" }),
  },
  "remove-blank-lines": {
    tool: "text-cleaner",
    values: () => ({ operation: "remove-blank-lines" }),
  },
  "dedupe-lines": {
    tool: "remove-duplicate-lines",
    values: () => ({}),
  },
  "sort-lines": {
    tool: "sort-lines",
    values: () => ({}),
  },
  replace: {
    tool: "find-replace",
    values: (options) => ({
      find: text(options, "find"),
      replace: text(options, "replace"),
    }),
  },
}

export const legacyTransformTarget = (operation: string): LegacyTransformTarget | undefined =>
  LEGACY_TRANSFORM_TARGETS[operation]
