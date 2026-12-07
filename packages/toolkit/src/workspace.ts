import type { Block } from "./blocks.ts"

/**
 * The data a workspace component receives and emits (CONTRACTS §6).
 *
 * These are plain values, not an `effect/ui` type: the toolkit stays UI-free,
 * and both the host in `apps/web` and the component in `packages/tools` can
 * agree on the wire shape without either importing the other.
 */

/**
 * One file staged through the shell's dropzone or the Desk. A workspace is an
 * editor, so it gets the bytes as well as the metadata; a job would resolve
 * them later in its host.
 */
export interface WorkspaceStagedFile {
  readonly id: string
  readonly name: string
  readonly size: number
  readonly mime: string
  readonly file: File
}

/** One header action the workspace asks the shell to render. */
export interface WorkspaceAction {
  readonly id: string
  readonly label: string
  readonly primary?: boolean
  readonly disabledReason?: string
}

export type WorkspaceStatusTone = "idle" | "busy" | "done" | "error"

/** The one-line status the workspace asks the shell to show. */
export interface WorkspaceStatus {
  readonly text: string
  readonly tone: WorkspaceStatusTone
}

/**
 * A header action the visitor clicked. The nonce changes on every click, so
 * the component can react even when the same action is pressed twice.
 */
export interface WorkspaceInvocation {
  readonly action: string
  readonly nonce: number
}

/** Props the shell passes to a workspace component. */
export interface WorkspaceComponentProps {
  readonly presetSlug: string
  /** Preset defaults merged with locked values, as raw field values. */
  readonly values: Readonly<Record<string, unknown>>
  readonly staged: ReadonlyArray<WorkspaceStagedFile>
  readonly invoke: WorkspaceInvocation | null
}

/** Events a workspace component emits to the shell. */
export interface WorkspaceComponentEvents {
  readonly ActionsChanged: {
    readonly actions: ReadonlyArray<WorkspaceAction>
  }
  readonly StatusChanged: WorkspaceStatus
  /** The shell offers Download and Save to Desk for file blocks. */
  readonly OutputsReady: {
    readonly blocks: ReadonlyArray<Block>
  }
}

/** The tagged union an `effect/ui` component declares as its events. */
export type WorkspaceComponentEvent = {
  readonly [K in keyof WorkspaceComponentEvents]: {
    readonly _tag: K
  } & WorkspaceComponentEvents[K]
}[keyof WorkspaceComponentEvents]
