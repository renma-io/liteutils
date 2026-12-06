import { Stream } from "effect"
import { snapshots } from "@xstate/effect"
import { StackRuntime } from "./stackRuntime.ts"
import { toStackView, type StackView } from "./stackView.ts"

export interface StackSnapshot {
  readonly ready: boolean
  readonly stacks: ReadonlyArray<StackView>
}

/**
 * One subscription per component that needs live stacks. The actor starts
 * with its current snapshot, so a page opened after the queue finished still
 * shows the record; no timer or polling is involved.
 */
export const stackSnapshots: Stream.Stream<StackSnapshot, never, StackRuntime> =
  Stream.fromEffect(StackRuntime).pipe(
    Stream.flatMap((runtime) => snapshots(runtime.actor)),
    Stream.map((snapshot) => ({
      ready: snapshot.value !== "loading",
      stacks: snapshot.context.stacks.map(toStackView),
    })),
  )
