export type PairingMood = "editorial" | "modern" | "friendly" | "technical"

export interface FontPairing {
  readonly name: string
  readonly heading: string
  readonly body: string
  readonly note: string
}

const PAIRINGS: Readonly<Record<PairingMood, ReadonlyArray<FontPairing>>> = {
  editorial: [
    {
      name: "Journal",
      heading: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
      body: '"Charter", Georgia, "Times New Roman", serif',
      note: "A bookish serif headline over an even more readable serif body. Classic for essays and reports.",
    },
    {
      name: "Magazine",
      heading: '"Bodoni 72", Didot, "Times New Roman", serif',
      body: '"Inter", system-ui, -apple-system, sans-serif',
      note: "A high-contrast display face paired with a neutral sans. The jump in texture keeps long captions light.",
    },
    {
      name: "Letterpress",
      heading: 'Rockwell, "Roboto Slab", Georgia, serif',
      body: '"Source Serif 4", Georgia, serif',
      note: "A slab heading gives structure; the quieter serif body keeps the reading rhythm calm.",
    },
  ],
  modern: [
    {
      name: "Product",
      heading: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
      body: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
      note: "One family at two weights is the safest interface pairing: fewer files, fewer mismatches.",
    },
    {
      name: "Editorial tech",
      heading: '"Space Grotesk", "Arial Narrow", system-ui, sans-serif',
      body: '"Source Serif 4", Georgia, serif',
      note: "A slightly technical sans over a warm serif body, useful when a product page needs to feel human.",
    },
    {
      name: "Swiss",
      heading: 'Helvetica, "Neue Haas Grotesk", Arial, sans-serif',
      body: '"IBM Plex Sans", "Segoe UI", sans-serif',
      note: "Two neutral grotesques with different widths; the headline stays tight while the body opens up.",
    },
  ],
  friendly: [
    {
      name: "Welcome",
      heading: '"Avenir Next", "Segoe UI", Nunito, system-ui, sans-serif',
      body: 'Georgia, "Iowan Old Style", serif',
      note: "A rounded sans heading with a familiar serif body reads approachable without becoming childish.",
    },
    {
      name: "Classroom",
      heading: '"Trebuchet MS", "Segoe UI", sans-serif',
      body: '"Verdana", Geneva, sans-serif',
      note: "Open counters and generous spacing make this pair comfortable at small sizes and on projectors.",
    },
    {
      name: "Storybook",
      heading: '"Baskerville", "Palatino Linotype", Georgia, serif',
      body: '"Gill Sans", "Segoe UI", sans-serif',
      note: "A literary heading balanced by a light humanist sans; good for invitations, notes and short pages.",
    },
  ],
  technical: [
    {
      name: "Terminal",
      heading: '"IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, monospace',
      body: '"Inter", system-ui, -apple-system, sans-serif',
      note: "Mono headings signal code; a proportional body keeps paragraphs from feeling like a terminal dump.",
    },
    {
      name: "Datasheet",
      heading: '"IBM Plex Sans", "Segoe UI", sans-serif',
      body: '"IBM Plex Mono", ui-monospace, monospace',
      note: "A clean sans for headings with mono for labels, numbers and short annotations.",
    },
    {
      name: "Blueprint",
      heading: '"Archivo", "Arial Black", system-ui, sans-serif',
      body: '"Roboto Mono", ui-monospace, monospace',
      note: "A compact display sans over mono body copy; use it for specs, changelogs and technical notes.",
    },
  ],
}

export const pairingsFor = (mood: PairingMood): ReadonlyArray<FontPairing> =>
  PAIRINGS[mood] ?? PAIRINGS.editorial

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")

export const pairingCss = (pairings: ReadonlyArray<FontPairing>): string =>
  [
    ":root {",
    ...pairings.flatMap((pairing, index) => [
      `  --pair-${index + 1}-heading: ${pairing.heading};`,
      `  --pair-${index + 1}-body: ${pairing.body};`,
    ]),
    "}",
  ].join("\n")

/** Trusted, escaped markup: no scripts, stylesheets or external resources. */
export const pairingPreview = (
  pairings: ReadonlyArray<FontPairing>,
  headline: string,
  body: string,
  headingSize: number,
  bodySize: number,
): string => {
  const cards = pairings
    .map(
      (pairing) => `
<article style="border:1px solid rgba(33,29,23,.18);border-radius:12px;padding:16px;background:#faf7f0">
  <p style="margin:0 0 4px;font:600 10px/1.2 ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#6b6258">${escapeHtml(pairing.name)}</p>
  <h3 style="margin:0 0 6px;font-family:${escapeHtml(pairing.heading)};font-size:${Math.round(headingSize)}px;line-height:1.1">${escapeHtml(headline)}</h3>
  <p style="margin:0 0 8px;font-family:${escapeHtml(pairing.body)};font-size:${Math.round(bodySize)}px;line-height:1.45">${escapeHtml(body)}</p>
  <p style="margin:0;font:12px/1.4 system-ui,sans-serif;color:#6b6258">${escapeHtml(pairing.note)}</p>
</article>`,
    )
    .join("")
  return `<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${cards}</div>`
}
