import { Html } from "effect/ui/html"

export interface PrivacyStampOptions {
  readonly detail: string
  readonly className?: string | undefined
}

/**
 * The expandable proof stamp from the pre-shell page. It stays on the home
 * proof strip and the privacy page; tool pages get the one-line statement in
 * the status line instead (UI_SPEC §1).
 */
export const PrivacyStamp = <Msg>(h: Html.H<Msg>, options: PrivacyStampOptions) =>
  h.details
    .class(
      Html.classNames(
        "privacy-stamp flex max-w-full flex-col rounded-[var(--radius-field)]",
        "border border-hairline bg-card p-1",
        options.className,
      ),
    )
    .children(
      h.summary
        .class(
          Html.classNames(
            "flex cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1",
            "font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-ink-3",
            "[&::-webkit-details-marker]:hidden",
          ),
        )
        .attr("aria-label", "LOCAL · 0 REQUESTS · OFFLINE READY")
        .children(h.span.children("LOCAL · 0 REQUESTS · OFFLINE READY")),
      h.p
        .class(
          Html.classNames(
            "stamp-detail mt-1 max-w-sm border-t border-dashed border-hairline",
            "px-2 pb-1 pt-2 text-xs leading-relaxed text-ink-3",
          ),
        )
        .children(options.detail),
    )
