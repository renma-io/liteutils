---
status: accepted
date: 2026-12-09
---

# Jobs run in a generic worker host by default

`WorkerPool` and `workerSlotMachine` exist and are tested, but no engine
registers a worker ("No worker is used by this engine"), and the engine
packages are stubs. Every PDF, image and media job runs on the main thread.
The inventory adds video compression, background removal, OCR-adjacent and
batch tools that would freeze the page. We add **one generic module worker**
that receives `{ implId, files, values }`, imports that implementation's job
module through the generated registry, and posts progress and result blocks
back. The executor routes a job to the worker unless its definition says
`runsIn: "main"`. That opt-out is for tools that need the DOM, such as
`HTMLVideoElement` or `MediaRecorder`. `workerSlotMachine` owns idle eviction
and crash isolation for the host.

## Considered options

- _One worker per engine_ (the scaffold's design). Rejected: engines are no
  longer the unit of code (ADR 0001), and per-engine workers duplicate the
  loading logic.
- _Delete the worker scaffolding and stay on the main thread._ Rejected for
  heavy jobs. It remains the fallback for `runsIn: "main"`.

## Consequences

- Job modules must not touch `document` or `window`. They may use
  `OffscreenCanvas`, `createImageBitmap`, `fetch` of same-origin assets and
  WASM.
- The CSP already allows `worker-src 'self' blob:`. Keep `connect-src 'none'`.
  **Update (Phase 8.2):** the PDF-security tool needs its wasm asset, so the
  shipped policy is `connect-src 'self'` (same-origin only) plus
  `'wasm-unsafe-eval'` in `script-src`. Third-party origins stay blocked. The
  shipped policy and its audit are recorded in
  [`../ARCHITECTURE.md` §10](../ARCHITECTURE.md#10-local-only-and-the-csp).
- The host runs as a small pool (up to `min(4, hardwareConcurrency − 1)`
  slots, at least one) so stacks can process several files at once (ADR 0011).
  One slot is kept for the tool page.
