import { Html } from "effect/ui/html"
import { Drawer } from "effect/ui/kit"
import { REPO_URL } from "../github.ts"
import { Icon } from "../Icon.ts"
import { IconButton } from "../ui/index.ts"
import { SidebarContent, type SidebarProps } from "./Sidebar.ts"

export interface MobileNavProps<Msg> extends SidebarProps<Msg> {
  readonly open: boolean
  readonly onOpen: NoInfer<Msg>
  readonly onClose: NoInfer<Msg>
}

/**
 * Below 1024 px the sidebar becomes a kit `Drawer` opened from a 56 px top
 * bar. The drawer keeps the same navigation as the desktop sidebar so there
 * is one source of category counts and current-page state.
 */
export const MobileNav = <Msg>(h: Html.H<Msg>, props: MobileNavProps<Msg>) =>
  Drawer(h, {
    props: {
      open: props.open,
      modal: true,
      swipeDirection: "left",
    },
    onEmit: {
      RequestedOpen: () => props.onOpen,
      RequestedClose: () => props.onClose,
      Settled: () => undefined,
      Snapped: () => undefined,
    },
    view: (drawer) =>
      h.div.class("lg:hidden").children(
        h.header
          .class(
            "sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-hairline bg-canvas/95 px-3 backdrop-blur-md",
          )
          .attr("data-testid", "mobile-nav")
          .children(
            drawer
              .trigger(
                IconButton(h, {
                  label: "Open navigation",
                  size: "lg",
                  variant: "quiet",
                }),
              )
              .children(Icon(h, "menu")),
            h.a
              .class("inline-flex min-h-11 items-center gap-2 text-ink no-underline")
              .attr("href", "/")
              .children(
                h.span
                  .class(
                    "grid size-8 place-items-center rounded-lg bg-brand text-sm font-semibold text-on-brand",
                  )
                  .children("L"),
                h.span.class("text-[16px] font-semibold tracking-tight").children("Liteutils"),
              ),
            h.a
              .class(
                Html.classNames(
                  "ml-auto inline-flex size-11 items-center justify-center rounded-[var(--radius-field)]",
                  "text-ink-3 no-underline transition-colors hover:text-ink",
                ),
              )
              .attr("href", REPO_URL)
              .attr("target", "_blank")
              .attr("rel", "noopener noreferrer")
              .attr("aria-label", "GitHub")
              .children(Icon(h, "github", "size-5")),
            h.button
              .class(
                Html.classNames(
                  "inline-flex h-11 items-center gap-2 rounded-[var(--radius-field)] border",
                  "border-hairline bg-card px-2.5 text-sm text-ink-3 transition-colors hover:text-ink",
                ),
              )
              .attr("type", "button")
              .attr("aria-label", "Search tools ⌘K")
              .on("click", props.openSearch)
              .children(
                Icon(h, "search"),
                h.kbd
                  .class(
                    "hidden rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[10px] sm:inline",
                  )
                  .attr("aria-hidden", "true")
                  .children("⌘K"),
              ),
          ),
        drawer.portal(h.div)?.children(
          drawer.backdrop(h.div.class("fixed inset-0 z-50 bg-ink/35 backdrop-blur-sm")),
          drawer.viewport(h.div.class("fixed inset-0 z-50 flex")).children(
            drawer
              .popup(
                h.div.class(
                  "flex h-dvh w-[min(20rem,88vw)] flex-col overflow-y-auto border-r border-hairline bg-canvas shadow-pop",
                ),
              )
              .children(
                h.div
                  .class(
                    "flex h-14 shrink-0 items-center justify-between border-b border-hairline px-3",
                  )
                  .children(
                    h.a
                      .class("inline-flex items-center gap-2 text-ink no-underline")
                      .attr("href", "/")
                      .on("click", props.onClose)
                      .children(
                        h.span
                          .class(
                            "grid size-8 place-items-center rounded-lg bg-brand text-sm font-semibold text-on-brand",
                          )
                          .children("L"),
                        h.span
                          .class("text-[16px] font-semibold tracking-tight")
                          .children("Liteutils"),
                      ),
                    drawer
                      .close(
                        IconButton(h, {
                          label: "Close navigation",
                          size: "lg",
                          variant: "quiet",
                        }),
                      )
                      .children(Icon(h, "x")),
                  ),
                h.div.class("min-h-0 flex-1").children(
                  SidebarContent(h, {
                    ...props,
                    mobile: true,
                    // The drawer's own close button is the close affordance;
                    // nav links also close it so a tap never leaves it open.
                    openSearch: props.openSearch,
                    closeMobile: props.onClose,
                  }),
                ),
              ),
          ),
        ),
      ),
  })
