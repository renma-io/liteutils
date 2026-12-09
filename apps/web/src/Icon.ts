import { Html } from "effect/ui/html"
import type { IconName } from "@liteutils/toolkit"

/**
 * Inline SVG icon set. Every icon is drawn on a 24x24 grid with a 1.7px
 * stroke so it stays legible at 16-20px and inherits the surrounding text
 * colour. Paths are authored here rather than pulled from a dependency: the
 * app ships offline and the set only needs the shapes the catalog uses.
 */

const circle = (cx: number, cy: number, r: number): string =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`

const ICONS = {
  // Category and tool icons (names match `IconName` in the generated index).
  folder: ["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  camera: ["M4 8h3l2-3h6l2 3h3v10H4z", circle(12, 13, 3.5)],
  waveform: ["M3 12h2l2-6 3 12 3-14 3 16 2-8h3"],
  terminal: ["M4 5h16v14H4z", "m7 9 3 3-3 3", "M13 15h4"],
  text: ["M6 5h12", "M12 5v14", "M8 19h8"],
  palette: [
    "M12 3a9 9 0 1 0 0 18h1.5a1.8 1.8 0 0 0 1.2-3.1 1.8 1.8 0 0 1 1.2-3.1H18A3 3 0 0 0 21 12a9 9 0 0 0-9-9z",
    circle(7.5, 11.5, 1),
    circle(12, 7.5, 1),
    circle(16.5, 11.5, 1),
  ],
  receipt: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 7h6", "M9 11h6", "M9 15h4"],
  drawer: ["M4 4h16v16H4z", "M4 12h16", "M9 8h6", "M9 16h6"],
  lock: ["M6 11h12v9H6z", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3"],
  compass: [circle(12, 12, 9), "m15 9-4 2-2 4 4-2z"],
  pot: ["M5 9h14v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z", "M3 9h18", "M5 11H3v4h2", "M19 11h2v4h-2"],
  pulse: ["M3 12h4l2-5 4 10 2-5h6"],

  // Interface.
  search: [circle(10.5, 10.5, 6.5), "m15.5 15.5 4.5 4.5"],
  "arrow-right": ["M4 12h16", "m14 6 6 6-6 6"],
  home: ["m3 11 9-8 9 8", "M5 10v10h14V10"],
  grid: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"],
  star: ["m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"],
  clock: [circle(12, 12, 9), "M12 7v5l3 2"],
  "chevron-down": ["m6 9 6 6 6-6"],
  "chevron-right": ["m9 6 6 6-6 6"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  x: ["m6 6 12 12", "m18 6-12 12"],
  share: ["M12 16V4", "m8 8 4-4 4 4", "M5 13v6h14v-6"],

  // Tool icons.
  file: ["M6 3h8l4 4v14H6z", "M14 3v4h4"],
  merge: ["M4 6h6l4 6", "M4 18h6l4-6", "M14 12h6", "m17 9 3 3-3 3"],
  split: ["M4 12h6", "M10 12l4-6h6", "M10 12l4 6h6", "m17 3 3 3-3 3", "m17 15 3 3-3 3"],
  compress: ["M4 9h16", "M4 15h16", "m8 5 4 4 4-4", "m8 19 4-4 4 4"],
  layers: ["m12 3 9 5-9 5-9-5z", "m3 13 9 5 9-5", "m3 17 9 5 9-5"],
  pen: ["M4 20l4-1 10-10-3-3L5 16z", "m13 5 3 3"],
  "eye-off": [
    "m3 3 18 18",
    "M10.6 5.1A10.5 10.5 0 0 1 12 5c5 0 9 4.5 9 7a12 12 0 0 1-2.2 3.3",
    "M6.3 6.3C4.2 7.7 3 9.7 3 12c0 2.5 4 7 9 7a10 10 0 0 0 4-.8",
    "M9.9 9.9a3 3 0 0 0 4.2 4.2",
  ],
  stamp: ["M8 3h8v6l1 3H7l1-3z", "M5 16h14v5H5z", "M7 16v-4h10v4"],
  hash: ["M5 9h14", "M5 15h14", "M9 4l-2 16", "M17 4l-2 16"],
  image: ["M4 5h16v14H4z", circle(9, 9.5, 1.5), "m4 19 5-6 4 4 3-3 4 5"],
  crop: ["M7 3v14h14", "M3 7h14v14"],
  rotate: [
    "M4 10a8 8 0 0 1 13.5-4.5L20 8",
    "M20 4v4h-4",
    "M20 14a8 8 0 0 1-13.5 4.5L4 16",
    "M4 20v-4h4",
  ],
  resize: ["M5 5h14v14H5z", "m9 15 6-6", "m11 9h4v4"],
  shuffle: ["M4 7h4l8 10h4", "M4 17h4l8-10h4", "m17 4 3 3-3 3", "m17 14 3 3-3 3"],
  sparkles: ["m12 3 2 5 5 2-5 2-2 5-2-5-5-2 5-2z", "M19 15l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"],
  scissors: [circle(6, 7, 2.5), circle(6, 17, 2.5), "m8 9 12 8", "m8 15 12-8"],
  music: ["M9 17V5l10-2v12", circle(6, 17, 3), circle(16, 15, 3)],
  film: ["M4 4h16v16H4z", "M8 4v16", "M16 4v16", "M4 9h4", "M4 15h4", "M16 9h4", "M16 15h4"],
  mic: ["M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3", "M6 12a6 6 0 0 0 12 0", "M12 18v3"],
  code: ["m8 8-4 4 4 4", "m16 8 4 4-4 4", "m13 5-2 14"],
  table: ["M4 4h16v16H4z", "M4 10h16", "M4 15h16", "M10 4v16"],
  diff: ["M6 4v16", "M18 4v16", "M3 8h6", "M15 16h6"],
  key: [circle(15.5, 8.5, 4.5), "m12.2 11.8-8.2 8.2", "m6 17 3 3"],
  link: [
    "M10 14a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1",
    "M14 10a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1",
  ],
  type: ["M4 5h16", "M12 5v14", "M8 19h8"],
  list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h1", "M3 12h1", "M3 18h1"],
  replace: ["M4 7h11", "m12 4 3 3-3 3", "M20 17H9", "m12 14-3 3 3 3"],
  banknote: ["M3 6h18v12H3z", circle(12, 12, 2.5), "M6 9h1", "M17 15h1"],
  "trending-up": ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  calculator: ["M6 3h12v18H6z", "M9 7h6", "M9 12h2", "M13 12h2", "M9 16h2", "M13 16h2"],
  scale: ["M12 4v16", "M6 20h12", "M4 7h16", "m4 7-2 5h4z", "m20 7-2 5h4z"],
  ruler: ["m4 14 10-10 6 6-10 10z", "m7 11 2 2", "m10 8 2 2", "m13 5 2 2"],
  qr: [
    "M4 4h6v6H4z",
    "M14 4h6v6h-6z",
    "M4 14h6v6H4z",
    "M14 14h2v2h-2z",
    "M18 14h2v2h-2z",
    "M14 18h2v2h-2z",
    "M18 18h2v2h-2z",
  ],
  dice: ["M5 5h14v14H5z", circle(9, 9, 1), circle(15, 9, 1), circle(9, 15, 1), circle(15, 15, 1)],
  flame: ["M12 3c3 4 6 6 6 10a6 6 0 0 1-12 0c0-2 1-4 3-6 0 2 1 3 2 3 0-3 0-5 1-7z"],
  droplet: ["M12 3c3.5 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2.5-6 6-10z"],
  heart: ["M12 20s-7-4.5-7-9.5A3.5 3.5 0 0 1 12 8a3.5 3.5 0 0 1 7 2.5C19 15.5 12 20 12 20z"],
  moon: ["M20 14.5A8 8 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"],
  archive: ["M3 5h18v4H3z", "M5 9h14v11H5z", "M10 13h4"],
  rename: ["M4 20h16", "M14 4h4v4", "M7 17 17 7l-3-3L4 14z"],
  copy: ["M8 8h12v12H8z", "M4 16V4h12"],
  eye: ["M3 12c0-2.5 4-7 9-7s9 4.5 9 7-4 7-9 7-9-4.5-9-7", circle(12, 12, 3)],
  shield: ["M12 3 20 6v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6z"],
  contrast: [circle(12, 12, 9), "M12 3v18", "M12 3a9 9 0 0 1 0 18"],
  square: ["M5 5h14v14H5z", "M8 5v14"],
} as const satisfies Record<IconName, ReadonlyArray<string>>

/**
 * Interface-only icons live outside the catalog vocabulary: a tool preset
 * never draws a checkmark, but a copy button confirms one.
 */
const UI_ICONS = {
  check: ["m5 13 4 4L19 7"],
  github: [
    "M9 19c-4 1-4-2-6-2m12 4v-3c0-1 0-2-1-2 3 0 6-1 6-6 0-1-1-2-1-3 0-1 0-2-1-3 0 0-1 0-3 1h-6C7 3 6 3 6 3 5 4 5 5 5 6 4 7 4 8 4 9c0 5 3 6 6 6-1 1-1 1-1 2v4",
  ],
} as const

const ALL_ICONS = { ...ICONS, ...UI_ICONS } as const

export type UiIconName = IconName | keyof typeof UI_ICONS

export type { IconName }

const ICON_NAME_SET: ReadonlySet<string> = new Set(Object.keys(ICONS))

/** Narrow a catalog string to the icon set, so category icons stay typed. */
export const isIconName = (value: string): value is IconName => ICON_NAME_SET.has(value)

// The stroke setup is shared by every icon; styles.css declares it once so a
// page does not repeat six presentation attributes per icon.
export const Icon = <Msg>(h: Html.H<Msg>, name: UiIconName, className = "size-4") =>
  h.svg
    .class(`icon ${className}`)
    .attr("viewBox", "0 0 24 24")
    .attr("aria-hidden", "true")
    .children(...ALL_ICONS[name].map((d) => h.path.attr("d", d)))
