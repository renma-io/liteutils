# Audits

This file records the reproducible performance, accessibility, and offline
audits for Liteutils. It is a snapshot, not a badge: rerun the commands below
after any change that touches the shell, hydration, fonts, or the service
worker.

> **Historical snapshot.** The measurements below were taken before the
> Phase 2-9 rearchitecture. The catalog is now generated from
> `packages/tools` (586 pages on 273 implementations), and the current
> architecture is in [`ARCHITECTURE.md`](./ARCHITECTURE.md). Re-run the commands
> before quoting these numbers; `docs/plan/PROGRESS.md` records the current
> phase-level results.

## Environment

- Linux sandbox, production Vite build served by `vite preview` at
  `http://127.0.0.1:4173`.
- Lighthouse `13.7.0` through `pnpm dlx`.
- Playwright Chromium `1255` (`/root/.cache/ms-playwright/chromium-1255`).
- Lighthouse mobile is the default mobile emulation; desktop uses
  `--preset=desktop`.
- Every run starts from a cold browser profile. The service worker registers
  after `load`, so installation is not part of the initial paint.

## Build budget

```
$ pnpm --filter @liteutils/web build
[liteutils] audited 41 JS chunks and 320 HTML pages for local-only resources
[liteutils] largest chunk assets/es-2R1mB6im.js at 170.6 KB gzip
[liteutils] entry assets/index-UWhL7ACB.js at 8.0 KB gzip (budget 20 KB)
[liteutils] static export audit passed
```

`scripts/audit-build.mjs` reads the real module entry from `dist/index.html`
and fails above 20 KB gzip. The entry is **8.0 KB gzip**. The Desk, Stacks,
Recipes, and tool workbench are separate chunks.

## Lighthouse results

Artifacts live in `lighthouse/` next to this document.

| URL                  | Preset  | Performance | Accessibility | FCP   | LCP   | TBT    | CLS   | SI    |
| -------------------- | ------- | ----------- | ------------- | ----- | ----- | ------ | ----- | ----- |
| `/`                  | mobile  | **0.84**    | **1.00**      | 1.2 s | 1.2 s | 620 ms | 0.000 | 1.7 s |
| `/tools/json-format` | mobile  | **0.90**    | **1.00**      | 1.0 s | 1.0 s | 410 ms | 0.001 | 1.3 s |
| `/tools/pdf-merge`   | mobile  | **0.87**    | **1.00**      | 1.0 s | 1.0 s | 530 ms | 0.002 | 1.5 s |
| `/`                  | desktop | **1.00**    | **1.00**      | 0.3 s | 0.3 s | 70 ms  | 0.006 | 0.6 s |
| `/tools/json-format` | desktop | **0.99**    | **1.00**      | 0.3 s | 0.3 s | 120 ms | 0.003 | 0.4 s |

Accessibility is 100 on every audited page and preset. The previously failing
`color-contrast`, `html-has-lang`, and `label-content-name-mismatch` audits all
score 1.0.

Mobile scores move with host load, so treat a single run as a sample. Across
repeated runs:

- Home mobile: **0.84–0.95** (median about 0.91).
- `json-format` mobile: **0.82–0.90** (median about 0.86).
- `pdf-merge` mobile: **0.81–0.89** (median about 0.84).
- Desktop pages: **0.99–1.00**.
- LCP stayed at **1.0–1.2 s** on mobile, well under the 2.5 s target.
- CLS stayed at or below **0.006** on every run.
- Mobile TBT is the remaining gap: hydration and framework module evaluation
  produce 410–810 ms of blocking time under Lighthouse's 4× CPU throttle.
- Failing diagnostics on mobile tool pages: `total-blocking-time`,
  `max-potential-fid`, `interactive`, `mainthread-work-breakdown`,
  `unused-javascript` (about 54 KB in `vendor-effect` and 21 KB in
  `vendor-xstate`), `network-dependency-tree-insight`, and
  `render-blocking-insight` (one 8.7 KB stylesheet).

### Repro command

```sh
pnpm --filter @liteutils/web build
pnpm --filter @liteutils/web preview --port 4173 --host 127.0.0.1

CHROME_PATH=/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome \
LD_LIBRARY_PATH=/opt/playwright-libs/usr/lib/x86_64-linux-gnu \
pnpm dlx lighthouse http://127.0.0.1:4173/tools/json-format \
  --output=json --output-path=lighthouse/tool-json-mobile.json \
  --only-categories=performance,accessibility \
  --chrome-flags="--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage" \
  --quiet
```

Add `--preset=desktop` for the desktop column.

### What already helps

- The entry is 8.0 KB gzip; route pages and the workbench are lazy chunks.
- Recipe and stack command layers load with the pages that use them.
- Tool chunks are per implementation, not per drawer (one lazy chunk per
  implementation, not 564 requests).
- The closed command palette no longer hydrates a result list.
- Below-the-fold tool sections use `content-visibility: auto`.
- Service worker installation is deferred until after `load`.
- The header PWA controls and palette use stable accessible names.

### Open performance work

The structural catalog and workbench items that were open when this audit was
taken shipped during the rearchitecture: the generated index replaced the old
`catalog.json`, and the compute, job and workspace hosts replaced the generic
workbench. The remaining open item is mobile hydration cost, not another CSS
tweak: revisit effect/ui hydration granularity, or hydrate the static shell and
the workspace separately. The current build budget and page counts are reported
by `pnpm build` and recorded in `docs/plan/PROGRESS.md`.

Until then this document records the honest historical result: **mobile tool
pages are 0.82–0.90, desktop tool pages are 0.99–1.00, and accessibility is
1.00 everywhere.**

## Offline audit

`e2e/offline-phase1.spec.ts` installs the shell, warms every Phase 1 tool page,
saves one recipe per Phase 1 drawer, switches the browser context offline, and
then:

- opens and runs all 24 Phase 1 tools (Everyday, Ledger, Kitchen, Body) from
  their bundled examples;
- runs the four saved drawer recipes and asserts their output file names.

```
$ PLAYWRIGHT_CHROMIUM_LIBS=/opt/playwright-libs/usr/lib/x86_64-linux-gnu \
    pnpm exec playwright test e2e/offline-phase1.spec.ts --reporter=list
Running 1 test using 1 worker
  ✓  1 [chromium] › e2e/offline-phase1.spec.ts:69:1 › airplane mode runs every Phase 1 tool and its drawer recipe (38.6s)
  1 passed (39.8s)
```

The service worker precaches the shell, fonts, and every JS/CSS chunk with the
install. Prerendered tool pages use the `/tools/` `StaleWhileRevalidate` route
on first visit, matching the Phase 5 scope ("precache the shell and cache tool
chunks on first use"). A tool visited once then runs in airplane mode.

## What is still external

- Production launch on the canonical domain needs deployment and domain
  access.
- The 30-day post-launch qualitative review needs real user feedback.
- Mobile tool-page performance is an open engineering item described above.
