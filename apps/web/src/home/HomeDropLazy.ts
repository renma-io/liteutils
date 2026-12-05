import { Component } from "effect/ui"

/**
 * The universal drop card loads with the home page as its own chunk. The
 * shell entry only carries this lazy reference, not the sniff/match code.
 */
export const HomeDropLazy = Component.lazy("HomeDrop", () =>
  import("./HomeDrop.ts").then((module) => module.HomeDrop),
)
