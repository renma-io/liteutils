---
status: accepted
date: 2026-12-09
---

# Three tool kinds, and the job pipeline is only for jobs

Every tool today runs through one contract, `run(files, text, options) →
Stream<PROGRESS | OUTPUTS>`, driven by `toolPipelineMachine`. A BMI calculation
goes through the XState actor, the stream and the artifact store on a 350 ms
debounce, and editors such as a photo editor or PDF page organizer cannot be
expressed as a single run at all. We split tools into three kinds with
different runtimes:

- **Compute**: a pure, synchronous `compute(values) → Result`. It runs inside
  the view on every change and during prerender. No Run button and no
  pipeline. About 60% of the inventory.
- **Job**: files in, files out, with progress and cancel. It runs through
  `toolPipelineMachine` and, by default, in a worker (ADR 0007). This is the
  work XState is good at.
- **Workspace**: an interactive editor that ships its own component. The shell
  gives it the header actions slot, the status line and staged files.

## Considered options

- _Keep one contract and add a live mode_ (the current interim). Rejected: it
  keeps the pipeline overhead for pure math, needs revision counters to fake
  liveness, and still cannot host editors.
- _Every tool ships its own component._ Rejected: 260 bespoke pages with no
  shared layout, which is the opposite of ADR 0001.

## Consequences

- Compute results can be server-rendered from defaults, so the first paint
  of a calculator already shows an answer.
- Each kind declares what it takes and what it gives, so recipes can chain
  compute and job tools without the per-run pipeline (ADR 0010). Stacks run
  any chainable tool or recipe over many inputs (ADR 0011).
- A workspace is chainable only through an optional non-interactive `batch`
  run.
