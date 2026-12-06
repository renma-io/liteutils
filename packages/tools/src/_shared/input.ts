/**
 * Expected-input plumbing shared by the Desk file jobs.
 *
 * A `FileInputError` is user input the job can explain (a missing file, a
 * corrupt archive, a bomb-sized ZIP). It becomes a notice block; an abort,
 * an I/O failure or a programming error still fails the job.
 */

export class FileInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "FileInputError"
  }
}

export const fileInputError = (message: string): never => {
  throw new FileInputError(message)
}

export const messageOf = (cause: unknown): string =>
  cause instanceof Error && cause.message.trim().length > 0
    ? cause.message
    : "The file could not be read."

export const abortIfNeeded = (signal: AbortSignal): void => {
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
}

export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${count === 1 ? singular : pluralForm}`
