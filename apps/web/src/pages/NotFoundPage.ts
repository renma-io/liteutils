import { Html } from "effect/ui/html"
import { EmptyState, buttonClassName } from "../ui/index.ts"

/** `/404` and any unmatched route. */
export const NotFoundPage = <Msg>(h: Html.H<Msg>) =>
  h.div.class("page not-found").children(
    EmptyState(h, {
      variant: "page",
      titleAs: "h1",
      eyebrow: "404",
      title: "This page is not in the catalog.",
      description: "Try the directory or press ⌘K to search.",
      actions: h.a
        .class(buttonClassName({ variant: "primary" }))
        .attr("href", "/")
        .children("Back to all tools"),
    }),
  )
