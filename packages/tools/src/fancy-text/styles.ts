/**
 * Local Unicode maps for the fancy-text presets. Nothing here fetches a font
 * or asks the network for a glyph: every style is a deterministic code-point
 * substitution, and plain mode walks the same tables in reverse.
 *
 * The mappings only touch ASCII letters and digits. Everything else (emoji,
 * astral letters, punctuation, combining marks and text in other scripts)
 * falls through unchanged, which keeps surrogate pairs intact.
 */

export const STYLE_IDS = [
  "bold",
  "italic",
  "bold-italic",
  "script",
  "bold-script",
  "circled",
  "small-caps",
  "strikethrough",
  "upside-down",
] as const

export type StyleId = (typeof STYLE_IDS)[number]

export const STYLE_LABELS: Readonly<Record<StyleId, string>> = {
  bold: "Bold",
  italic: "Italic",
  "bold-italic": "Bold italic",
  script: "Cursive script",
  "bold-script": "Bold script",
  circled: "Bubble circles",
  "small-caps": "Small caps",
  strikethrough: "Strikethrough",
  "upside-down": "Upside down",
}

export const DIRECTIONS = ["fancy", "plain"] as const

export type Direction = (typeof DIRECTIONS)[number]

export const DIRECTION_LABELS: Readonly<Record<Direction, string>> = {
  fancy: "Fancy",
  plain: "Plain",
}

export const STRIKETHROUGH_MARK = "\u0336"

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWER = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"

type Pair = readonly [plain: string, styled: string]

const rangePairs = (
  characters: string,
  base: number,
  holes: Readonly<Record<string, number>> = {},
): ReadonlyArray<Pair> =>
  Array.from(characters, (plain, index) => {
    const codePoint = holes[plain] ?? base + index
    return [plain, String.fromCodePoint(codePoint)] as const
  })

const digitPairs = (base: number): ReadonlyArray<Pair> => rangePairs(DIGITS, base)

/**
 * Unicode leaves holes in the mathematical alphabets. The missing glyphs are
 * supplied by the letterlike symbols that the standard itself recommends, so
 * every Latin letter still has a matching styled form.
 */
const SCRIPT_UPPER_HOLES: Readonly<Record<string, number>> = {
  B: 0x212c,
  E: 0x2130,
  F: 0x2131,
  H: 0x210b,
  I: 0x2110,
  L: 0x2112,
  M: 0x2133,
  R: 0x211b,
}

const SCRIPT_LOWER_HOLES: Readonly<Record<string, number>> = {
  e: 0x212f,
  g: 0x210a,
  o: 0x2134,
}

const SMALL_CAP_CODE_POINTS = [
  0x1d00, 0x0299, 0x1d04, 0x1d05, 0x1d07, 0xa730, 0x0262, 0x029c, 0x026a, 0x1d0a, 0x1d0b, 0x029f,
  0x1d0d, 0x0274, 0x1d0f, 0x1d18, 0xa7af, 0x0280, 0xa731, 0x1d1b, 0x1d1c, 0x1d20, 0x1d21, 0x0078,
  0x028f, 0x1d22,
] as const

const smallCapsPairs = (): ReadonlyArray<Pair> =>
  Array.from(LOWER, (plain, index) => {
    const codePoint = SMALL_CAP_CODE_POINTS[index] ?? 0x0078
    return [plain, String.fromCodePoint(codePoint)] as const
  }).flatMap(([plain, styled]) => [[plain, styled] as Pair, [plain.toUpperCase(), styled] as Pair])

const circledDigits = (): ReadonlyArray<Pair> =>
  Array.from(DIGITS, (plain, index) => [
    plain,
    String.fromCodePoint(index === 0 ? 0x24ea : 0x2460 + index - 1),
  ])

type CharacterStyle = Exclude<StyleId, "strikethrough" | "upside-down">

const CHARACTER_MAPS: Readonly<Record<CharacterStyle, ReadonlyMap<string, string>>> = {
  bold: new Map([
    ...rangePairs(UPPER, 0x1d400),
    ...rangePairs(LOWER, 0x1d41a),
    ...digitPairs(0x1d7ce),
  ]),
  italic: new Map([...rangePairs(UPPER, 0x1d434), ...rangePairs(LOWER, 0x1d44e, { h: 0x210e })]),
  "bold-italic": new Map([...rangePairs(UPPER, 0x1d468), ...rangePairs(LOWER, 0x1d482)]),
  script: new Map([
    ...rangePairs(UPPER, 0x1d49c, SCRIPT_UPPER_HOLES),
    ...rangePairs(LOWER, 0x1d4b6, SCRIPT_LOWER_HOLES),
  ]),
  "bold-script": new Map([...rangePairs(UPPER, 0x1d4d0), ...rangePairs(LOWER, 0x1d4ea)]),
  circled: new Map([
    ...rangePairs(UPPER, 0x24b6),
    ...rangePairs(LOWER, 0x24d0),
    ...circledDigits(),
  ]),
  "small-caps": new Map(smallCapsPairs()),
}

const CHARACTER_STYLE_IDS = [
  "bold",
  "italic",
  "bold-italic",
  "script",
  "bold-script",
  "circled",
  "small-caps",
] as const satisfies ReadonlyArray<CharacterStyle>

/**
 * One glyph per plain letter, first table wins. Small caps map both cases to
 * one glyph, so their lowercase table is inserted before the uppercase one;
 * plain mode therefore returns lowercase, which is the only case the glyph
 * preserves.
 */
const PLAIN_BY_GLYPH = new Map<string, string>()
for (const style of CHARACTER_STYLE_IDS) {
  for (const [plain, styled] of CHARACTER_MAPS[style]) {
    if (plain === styled || PLAIN_BY_GLYPH.has(styled)) continue
    if ((styled.codePointAt(0) ?? 0) < 0x80) continue
    PLAIN_BY_GLYPH.set(styled, plain)
  }
}

/**
 * Typical flip-text table. Lowercase letters use mirrored Latin and IPA
 * glyphs; uppercase letters use the symbols people already read as flipped
 * capitals. ASCII digits are deliberately left alone because they have no
 * unambiguous mirrored forms.
 */
const UPSIDE_DOWN: Readonly<Record<string, string>> = {
  a: "ɐ",
  b: "q",
  c: "ɔ",
  d: "p",
  e: "ǝ",
  f: "ɟ",
  g: "ƃ",
  h: "ɥ",
  i: "ᴉ",
  j: "ɾ",
  k: "ʞ",
  l: "l",
  m: "ɯ",
  n: "u",
  o: "o",
  p: "d",
  q: "b",
  r: "ɹ",
  s: "s",
  t: "ʇ",
  u: "n",
  v: "ʌ",
  w: "ʍ",
  x: "x",
  y: "ʎ",
  z: "z",
  A: "∀",
  B: "𐐒",
  C: "Ɔ",
  D: "ᗡ",
  E: "Ǝ",
  F: "Ⅎ",
  G: "⅁",
  H: "H",
  I: "I",
  J: "ſ",
  K: "ʞ",
  L: "˥",
  M: "W",
  N: "N",
  O: "O",
  P: "Ԁ",
  Q: "Ό",
  R: "ᴚ",
  S: "S",
  T: "⊥",
  U: "∩",
  V: "Λ",
  W: "M",
  X: "X",
  Y: "⅄",
  Z: "Z",
}

const UPSIDE_DOWN_MAP = new Map(Object.entries(UPSIDE_DOWN))

const UPSIDE_DOWN_REVERSE = new Map<string, string>()
for (const [plain, flipped] of Object.entries(UPSIDE_DOWN)) {
  if (plain === flipped || UPSIDE_DOWN_REVERSE.has(flipped)) continue
  UPSIDE_DOWN_REVERSE.set(flipped, plain)
}

/**
 * Non-ASCII flipped glyphs are reliable evidence that a line was flipped.
 * Plain ASCII letters alone are ambiguous (`b` and `q` swap), so they only
 * participate once a marker is present.
 */
const UPSIDE_DOWN_MARKERS: ReadonlySet<string> = new Set(
  Object.values(UPSIDE_DOWN).filter((glyph) => (glyph.codePointAt(0) ?? 0) > 0x7f),
)

const SEGMENTER =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("en", { granularity: "grapheme" })
    : undefined

/** Split into grapheme clusters when available, otherwise code points. */
export const graphemes = (text: string): ReadonlyArray<string> =>
  SEGMENTER === undefined
    ? Array.from(text)
    : Array.from(SEGMENTER.segment(text), (part) => part.segment)

export const countGraphemes = (text: string): number => graphemes(text).length

const mapCharacters = (text: string, map: ReadonlyMap<string, string>): string =>
  Array.from(text, (character) => map.get(character) ?? character).join("")

const strikeLine = (cluster: string): string =>
  /[\r\n]/u.test(cluster) ? cluster : `${cluster}${STRIKETHROUGH_MARK}`

const flipLine = (line: string): string =>
  graphemes(line)
    .toReversed()
    .map((cluster) => mapCharacters(cluster, UPSIDE_DOWN_MAP))
    .join("")

const unflipLine = (line: string): string =>
  graphemes(line)
    .toReversed()
    .map((cluster) => mapCharacters(cluster, UPSIDE_DOWN_REVERSE))
    .join("")

const unflip = (text: string): string => text.replace(/[^\r\n]+/gu, unflipLine)

const hasUpsideDownMarker = (text: string): boolean =>
  Array.from(text).some((character) => UPSIDE_DOWN_MARKERS.has(character))

/**
 * Apply one style. Strikethrough and upside-down are structural operations;
 * the other styles are plain code-point substitutions. Newline sequences are
 * preserved, and upside-down reversal happens line by line so a paragraph
 * keeps its reading order.
 */
export const styleText = (text: string, style: StyleId): string => {
  switch (style) {
    case "strikethrough":
      return graphemes(text).map(strikeLine).join("")
    case "upside-down":
      return text.replace(/[^\r\n]+/gu, flipLine)
    default:
      return mapCharacters(text, CHARACTER_MAPS[style])
  }
}

/**
 * Remove every style in one pass. Deliberately no "normalise until stable"
 * loop: several mirrored pairs (p/d, b/q, n/u) would cycle forever. Styled
 * glyphs are looked up once, strikethrough marks are dropped, and the line is
 * unflipped only when a mirrored marker proves it was flipped.
 */
export const toPlainText = (text: string): string => {
  const unstyled = Array.from(text, (character) =>
    character === STRIKETHROUGH_MARK ? "" : (PLAIN_BY_GLYPH.get(character) ?? character),
  ).join("")
  return hasUpsideDownMarker(unstyled) ? unflip(unstyled) : unstyled
}
