---
status: accepted
date: 2026-12-09
---

# Stacks are persistent background runs, not a page

A stack today lives inside `/stacks`: you go there, pick one tool from a
dropdown of every file tool, re-enter its options in raw form controls, and
watch a receipt. The run belongs to the page component. Navigate away and it
is gone. Reload and the outputs (in-memory blob URLs) are lost. Files run one
at a time on the main thread, and the ZIP is built by re-fetching object
URLs. The tool pages promise "compress many images? Yes, with a Stack", but
cannot start one.

We make a **stack** one tool page or one recipe applied to a list of inputs,
tracked per input, and run by a **global stack queue**: an XState actor
hosted once in `entry-client.ts`, next to the workspace and PWA actors. Job
steps run on a pool of worker hosts (ADR 0007, up to
`min(4, hardwareConcurrency − 1)`), and compute steps run on the main thread.
Inputs and outputs are written to OPFS and the stack record to IndexedDB. A
reload therefore keeps finished outputs, and items that were running come
back as _interrupted_ with Retry. Stacks start wherever files are: dropping
several files on a tool page, running a recipe on several files, choosing
Desk files, or picking a folder. A tray in the shell shows progress on every
page, and `/stacks` becomes the inbox of current and past stacks.

## Considered options

- _Keep a dedicated stack page with a better form._ Rejected. Batch is
  something you do to a tool, not a place you go, and a page-scoped run
  cannot survive navigation.
- _Watch a folder and run automatically._ Rejected. The browser has no
  reliable folder-watch API, so it would mean polling and repeated
  permission prompts.

## Consequences

- Stack inputs are stored locally while a stack is unfinished. That changes
  what the privacy page must say. The defaults: inputs are deleted when every
  item has settled; outputs are kept until downloaded and cleared, or for 7
  days.
- Delivery choices are a ZIP, separate downloads, Save to Desk, or a folder
  (File System Access API, Chromium only, with the ZIP as fallback).
- Closing the tab during a run warns first. Runs never continue in the
  background after the tab is closed.
- `toolPipelineMachine` stays the lifecycle for the single run on a tool
  page. The stack queue reuses `workerSlotMachine` slots, not one pipeline per
  item.
