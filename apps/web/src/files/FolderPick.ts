import { Html } from "effect/ui/html"
import { Icon } from "../Icon.ts"

export interface FolderPickProps<Msg> {
  readonly label: string
  readonly testId: string
  readonly accept?: ReadonlyArray<string> | undefined
  readonly disabled?: boolean | undefined
  readonly onFiles: (files: ReadonlyArray<File>) => NoInfer<Msg>
  readonly className?: string | undefined
}

/**
 * A real `webkitdirectory` input. Folder drops and picks carry
 * `webkitRelativePath`, which is what the stack path helper keeps; the hidden
 * input stays a label so the control is a native file dialog on every browser
 * that supports folder selection.
 */
export const FolderPick = <Msg>(h: Html.H<Msg>, props: FolderPickProps<Msg>) =>
  h.label
    .class(
      Html.classNames(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-field)]",
        "border border-hairline bg-card px-4 text-sm font-medium text-ink-2",
        "transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink",
        props.disabled === true ? "pointer-events-none opacity-50" : "",
        props.className ?? "",
      ),
    )
    .children(
      Icon(h, "folder", "size-4"),
      h.span.children(props.label),
      h.input
        .attr("type", "file")
        .attr("multiple", "")
        .attr("webkitdirectory", "")
        .attr("directory", "")
        .attr("data-testid", props.testId)
        .attr("aria-label", props.label)
        .attr("disabled", props.disabled === true ? "" : undefined)
        .attr(
          "accept",
          props.accept === undefined || props.accept.length === 0
            ? undefined
            : [...props.accept].join(","),
        )
        .class("sr-only")
        .on("change", ({ files }) =>
          files.length === 0 ? undefined : props.onFiles([...files]),
        ),
    )
