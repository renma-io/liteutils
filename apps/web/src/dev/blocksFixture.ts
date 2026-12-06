import type { Result } from "@liteutils/toolkit"
import { B } from "@liteutils/toolkit"

const GALLERY_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 96" width="160" height="96" role="img" aria-label="Four bars rising left to right">
  <rect width="160" height="96" rx="10" fill="#f5f4f2"/>
  <rect x="22" y="54" width="20" height="26" rx="3" fill="#1d4ed8"/>
  <rect x="54" y="42" width="20" height="38" rx="3" fill="#e4572e"/>
  <rect x="86" y="30" width="20" height="50" rx="3" fill="#0a8f4f"/>
  <rect x="118" y="18" width="20" height="62" rx="3" fill="#b86e00"/>
</svg>`

const FILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80">
  <rect width="120" height="80" rx="8" fill="#1d4ed8"/>
  <path d="M28 56 44 38l12 12 10-18 26 24z" fill="#f5f4f2" opacity=".92"/>
  <circle cx="36" cy="25" r="7" fill="#f5f4f2" opacity=".92"/>
</svg>`

export const BLOCK_GALLERY_FILE_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(FILE_SVG)}`

/**
 * One fixture Result with every toolkit block kind. It is deliberately
 * deterministic: the dev gallery is a visual and accessibility checkpoint,
 * not a tool.
 */
export const BLOCK_GALLERY: Result = {
  primaryText: "Liteutils result block gallery",
  blocks: [
    B.metric("Balance after 10 years", "$16,288.95", {
      caption: "At 5% compounded monthly, after $10,000 in contributions",
      tone: "good",
    }),
    B.stats([
      ["Paid in", "$10,000"],
      ["Interest earned", "$6,288.95", { tone: "good", caption: "Tax not applied" }],
      ["Effective rate", "5.12%", { tone: "neutral" }],
      ["Monthly contribution", "$83.33"],
    ]),
    B.table(
      ["Year", { label: "Contributions", align: "end" }, { label: "Balance", align: "end" }],
      [
        ["1", "$11,000", "$11,279"],
        ["5", "$13,000", "$13,907"],
        ["10", "$16,000", "$16,289"],
      ],
      { title: "Balance by year", csvName: "block-gallery-balance.csv" },
    ),
    B.chart({
      title: "Revenue by quarter",
      type: "bar",
      categories: ["Q1", "Q2", "Q3", "Q4"],
      series: [{ label: "Revenue", values: [12_000, 16_500, 14_250, 21_000] }],
      format: "currency",
      currency: "USD",
    }),
    B.chart({
      title: "Reading and writing",
      type: "stacked-bar",
      categories: ["Mon", "Tue", "Wed"],
      series: [
        { label: "Read", values: [4, 6, 3] },
        { label: "Write", values: [2, 1, 4] },
      ],
      format: "number",
    }),
    B.chart({
      title: "Weekly visitors",
      type: "line",
      categories: ["W1", "W2", "W3", "W4", "W5"],
      series: [
        { label: "Visitors", values: [120, 240, 180, 400, 550] },
        { label: "Returning", values: [60, 110, 90, 210, 300] },
      ],
      format: "number",
    }),
    B.chart({
      title: "Files by kind",
      type: "pie",
      categories: ["PDF", "Images", "Text", "Other"],
      series: [{ label: "Files", values: [42, 30, 18, 10] }],
      format: "number",
    }),
    B.code(
      "json",
      `{\n  "gallery": "blocks",\n  "kinds": 14,\n  "charts": 4,\n  "runtimeDeps": 0\n}`,
      { fileName: "block-gallery.json" },
    ),
    B.text(
      "Every block is structured data. Copy and download are actions on the same result, and the first block is always the answer.",
      { fileName: "block-gallery.txt" },
    ),
    B.diff([
      { op: "same", text: "Liteutils result" },
      { op: "del", text: "receipt parsed from text" },
      { op: "add", text: "typed block renderer" },
      { op: "same", text: "and a copy action" },
    ]),
    B.json({
      gallery: true,
      kinds: ["metric", "stats", "table", "chart", "code", "text", "diff", "json"],
      nested: { block: "json", order: 9, stable: true },
      empty: [],
    }),
    B.swatches([
      { value: "#1d4ed8", label: "Accent" },
      { value: "#e4572e", label: "Brand" },
      { value: "#0a8f4f", label: "Good" },
      { value: "#b86e00", label: "Warn" },
      { value: "#d92d2d", label: "Bad" },
      { value: "#1a1a1a", label: "Ink" },
    ]),
    B.list([
      {
        primary: "result-block-0",
        secondary: "metric · the answer first",
        copy: "metric",
      },
      {
        primary: "result-block-11",
        secondary: "json · collapsible tree",
        copy: "json",
      },
      {
        primary: "result-block-15",
        secondary: "notice · an expected condition",
        copy: "notice",
      },
    ]),
    B.svg(GALLERY_SVG, "Four bars rising left to right", { fileName: "block-gallery.svg" }),
    B.html(
      '<main style="font-family: system-ui, sans-serif; padding: 24px; color: #1a1a1a"><h2 style="margin:0 0 8px">HTML result</h2><p style="margin:0">This preview runs inside an iframe with an empty sandbox.</p></main>',
    ),
    B.file("block-gallery.svg", "image/svg+xml", new Blob([FILE_SVG], { type: "image/svg+xml" }), {
      caption: "A small image result",
    }),
    B.notice(
      "info",
      "Every block kind is on this page",
      "Open the console: a render error would fail the dev gallery test. This route is not prerendered or listed in the sitemap.",
    ),
  ],
}

export const BLOCK_GALLERY_FILE_URLS: ReadonlyMap<string, string> = new Map([
  ["block-gallery.svg", BLOCK_GALLERY_FILE_URL],
])

export const fileUrlForGallery = (name: string): string | undefined =>
  BLOCK_GALLERY_FILE_URLS.get(name)
