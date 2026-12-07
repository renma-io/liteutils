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
    .class("status-line")
    .attr("data-testid", "status-line")
    .children(
      h.p
        .class("status-label")
        .children(
          h.span
            .class(Html.classNames("status-dot", dotClass[props.tone ?? "idle"]))
            .attr("aria-hidden", "true"),
          h.span.class("min-w-0 truncate").children(props.label),
        ),
      h.a
        .class("status-privacy")
        .attr("href", "/privacy")
        .children("Runs in this browser · nothing uploaded"),
    )
