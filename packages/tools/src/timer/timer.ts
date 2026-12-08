export type TimerMode = "timer" | "pomodoro" | "stopwatch"
export type PomodoroPhase = "focus" | "break" | "done"

export interface PomodoroState {
  readonly phase: PomodoroPhase
  readonly remaining: number
  readonly completed: number
  readonly running: boolean
}

const clampSeconds = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0

/** `3661` → `1:01:01`; shorter spans use `mm:ss`. */
export const clockText = (seconds: number): string => {
  const total = clampSeconds(seconds)
  const hours = Math.floor(total / 3_600)
  const minutes = Math.floor((total % 3_600) / 60)
  const rest = total % 60
  const pad = (value: number): string => String(value).padStart(2, "0")
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`
}

export const tickCountdown = (remaining: number): number => Math.max(0, clampSeconds(remaining) - 1)

export const initialPomodoro = (focusSeconds: number): PomodoroState => ({
  phase: "focus",
  remaining: Math.max(1, clampSeconds(focusSeconds)),
  completed: 0,
  running: false,
})

/**
 * One second of a Pomodoro run. A finished focus block immediately starts the
 * break; a finished break starts the next focus block. The run ends after the
 * requested number of focus blocks, not counting breaks.
 */
export const advancePomodoro = (
  state: PomodoroState,
  focusSeconds: number,
  breakSeconds: number,
  sessions: number,
): PomodoroState => {
  if (!state.running || state.phase === "done") return state
  const focus = Math.max(1, clampSeconds(focusSeconds))
  const pause = Math.max(1, clampSeconds(breakSeconds))
  const target = Math.max(1, clampSeconds(sessions))
  if (state.remaining > 1) return { ...state, remaining: state.remaining - 1 }
  if (state.phase === "focus") {
    const completed = state.completed + 1
    return completed >= target
      ? { phase: "done", remaining: 0, completed, running: false }
      : { phase: "break", remaining: pause, completed, running: true }
  }
  return { phase: "focus", remaining: focus, completed: state.completed, running: true }
}

export const formatStatus = (
  state: PomodoroState,
  breakSeconds: number,
  sessions: number,
): string =>
  state.phase === "done"
    ? `Complete · ${state.completed} of ${Math.max(1, sessions)} focus sessions`
    : `${state.phase === "focus" ? "Focus" : "Break"} · ${clockText(state.remaining)} · ${state.completed} of ${Math.max(1, sessions)} done${state.running ? "" : " · paused"}`
