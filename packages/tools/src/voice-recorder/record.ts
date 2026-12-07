import { fmt } from "@liteutils/toolkit"
import { MediaInputError } from "../_shared/media.ts"
import { qualityProfile, supportedMime } from "../_shared/video.ts"

const AUDIO_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const

export interface VoiceRecording {
  readonly file: File
  readonly seconds: number
  readonly extension: string
  readonly mime: string
}

/** The frozen output extension for the recorder's chosen MIME type. */
export const recordingExtension = (mime: string): string =>
  mime.startsWith("audio/mp4") ? "m4a" : mime.startsWith("audio/ogg") ? "ogg" : "webm"

export const voiceReceipt = (recording: VoiceRecording, quality: string): string =>
  [
    `Recorded ${recording.seconds.toFixed(1)} s from the microphone.`,
    `Format: ${recording.extension.toUpperCase()} · ${quality} quality`,
    `Output: ${recording.file.name} (${fmt.bytes(recording.file.size)})`,
    "The recording stayed in memory until this download. Nothing was uploaded.",
  ].join("\n")

/**
 * Capture one fixed-length microphone take. The browser's recorder runs in
 * real time and the stream is always stopped, including when the recorder or
 * the microphone fails. This intentionally has no synthetic offline fallback:
 * without a microphone there is nothing to record.
 */
export const recordVoice = async (
  durationSeconds: number,
  quality: string,
): Promise<VoiceRecording> => {
  if (typeof MediaRecorder === "undefined") {
    throw new MediaInputError(
      "This browser has no MediaRecorder, so it cannot record audio. Try a current Chrome, Edge, Firefox, or Safari.",
    )
  }
  if (typeof navigator === "undefined" || navigator.mediaDevices === undefined) {
    throw new MediaInputError(
      "This browser does not expose a microphone here. Open the page over HTTPS and allow microphone access.",
    )
  }
  const seconds = Math.max(1, Math.min(100, durationSeconds))
  const profile = qualityProfile(quality)
  const mime = supportedMime(AUDIO_CANDIDATES)
  if (mime === undefined) {
    throw new MediaInputError(
      "This browser cannot record a format it can also save. Try a current Chrome, Edge, Firefox, or Safari.",
    )
  }

  let stream: MediaStream | undefined
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    })
  } catch (cause) {
    const name = cause instanceof DOMException ? cause.name : ""
    if (name === "NotAllowedError" || name === "SecurityError") {
      throw new MediaInputError(
        "Microphone access was blocked. Allow the microphone in the site controls and press Record again.",
      )
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      throw new MediaInputError("No microphone was found. Connect one and press Record again.")
    }
    throw new MediaInputError(
      "The microphone could not start. Check the system input device and press Record again.",
    )
  }
  if (stream === undefined) {
    throw new MediaInputError(
      "The microphone could not start. Check the system input device and press Record again.",
    )
  }

  let recorder: MediaRecorder | undefined
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      audioBitsPerSecond: profile.audioBits,
    })
    const chunks: Array<Blob> = []
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    const stopped = new Promise<Blob>((resolve, reject) => {
      if (recorder === undefined) {
        reject(new Error("The audio recorder was not created."))
        return
      }
      recorder.onstop = () => {
        const baseMime = mime.split(";")[0] ?? mime
        resolve(new Blob(chunks, { type: baseMime }))
      }
      recorder.onerror = () => {
        reject(
          new Error(
            "The microphone stopped before the recording finished. Press Record and try again.",
          ),
        )
      }
    })
    recorder.start(250)
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, seconds * 1_000)
    })
    if (recorder.state !== "inactive") recorder.stop()
    const blob = await stopped
    if (blob.size === 0) {
      throw new MediaInputError(
        "The microphone produced an empty recording. Check the input level and try again.",
      )
    }
    const extension = recordingExtension(mime)
    const baseMime = mime.split(";")[0] ?? mime
    return {
      file: new File([blob], `memo.${extension}`, { type: baseMime }),
      seconds,
      extension,
      mime: baseMime,
    }
  } finally {
    if (recorder !== undefined && recorder.state !== "inactive") {
      try {
        recorder.stop()
      } catch {
        // The recorder may already have stopped itself.
      }
    }
    stream.getTracks().forEach((track) => track.stop())
  }
}
