import { Html } from "effect/ui/html"

export type StatusTone = "idle" | "run" | "done" | "warn"

export interface StatusLineProps {
  readonly label: string
  readonly tone?: StatusTone | undefined
}

const dotClass: Readonly<Record<StatusTone, string>> = {
  idle: "bg-ink-4",
  run: "bg-accent",
  done: "bg-ok",
  warn: "bg-warn",
}

/**
 * The one-line strip at the bottom of a tool workspace (UI_SPEC §1). It is
 * the only privacy statement on a tool page: the right-hand link is the one
 * place the copy "nothing uploaded" appears above the fold.
 */
export const StatusLine = <Msg>(h: Html.H<Msg>, props: StatusLineProps) =>
  h.div
    .class(
      "flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-y border-hairline bg-card-2 px-4 py-1.5 text-xs sm:px-6",
    )
    .attr("data-testid", "status-line")
    .children(
      h.p
        .class("m-0 flex min-w-0 items-center gap-2 text-ink-3")
        .children(
          h.span
            .class(
              Html.classNames("size-1.5 shrink-0 rounded-full", dotClass[props.tone ?? "idle"]),
            )
            .attr("aria-hidden", "true"),
          h.span.class("min-w-0 truncate").children(props.label),
        ),
      h.a
        .class("shrink-0 text-ink-3 no-underline hover:text-ink hover:underline")
        .attr("href", "/privacy")
        .children("Runs in this browser · nothing uploaded"),
    )
