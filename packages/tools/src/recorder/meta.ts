import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_AUDIO = true
const DEFAULT_MIRROR = false
const DEFAULT_QUALITY = "medium"
const DEFAULT_PHOTO_FORMAT = "png"
const QUALITIES = ["high", "medium", "low"] as const
const PHOTO_FORMATS = ["png", "jpeg"] as const

/**
 * Screen, webcam and still capture are acquisition, not a file transform: the
 * visitor opens a device and the result is a new file. The three presets lock
 * the mode and hide the controls that do not apply, and `chain: false` keeps a
 * live capture out of recipes and stacks.
 */
export const meta = defineMeta({
  id: "recorder",
  kind: "workspace",
  icon: "camera",
  chain: false,
  fields: {
    mode: F.choice("Capture", "screen", [
      ["screen", "Screen"],
      ["webcam", "Webcam"],
      ["photo", "Photo"],
    ]),
    duration: F.number("Stop after", 0, {
      min: 0,
      max: 300,
      step: 1,
      unit: "s",
      hint: "0 records until you press Stop. Set a limit for a hands-free take.",
      visibleWhen: { field: "mode", is: ["screen", "webcam"] },
    }),
    audio: F.toggle("Record audio", DEFAULT_AUDIO, {
      hint: "The browser may still omit system audio when the screen source does not allow it.",
      visibleWhen: { field: "mode", is: ["screen", "webcam"] },
    }),
    quality: F.choice(
      "Quality",
      DEFAULT_QUALITY,
      [
        ["high", "High"],
        ["medium", "Medium"],
        ["low", "Low"],
      ],
      { visibleWhen: { field: "mode", is: ["screen", "webcam"] } },
    ),
    mirror: F.toggle("Mirror preview", DEFAULT_MIRROR, {
      hint: "The saved photo or video is flipped to match the preview.",
      visibleWhen: { field: "mode", is: ["webcam", "photo"] },
    }),
    photoFormat: F.choice(
      "Photo format",
      DEFAULT_PHOTO_FORMAT,
      [
        ["png", "PNG"],
        ["jpeg", "JPEG"],
      ],
      { visibleWhen: { field: "mode", is: ["photo"] } },
    ),
  },
  presets: [
    {
      slug: "screen-recorder",
      name: "Screen Recorder",
      description:
        "Record a screen, window or tab with optional system audio and save the video locally.",
      category: "media",
      keywords: [
        "screen recorder",
        "record screen",
        "capture screen",
        "screen recording",
        "browser screen capture",
      ],
      locked: { mode: "screen" },
      defaults: { duration: 0, audio: DEFAULT_AUDIO, quality: DEFAULT_QUALITY },
      copy: {
        example: "A three-minute walkthrough → a WebM file on your device",
        howTo: [
          "Choose the screen, window or tab your browser offers",
          "Press Start; the recording begins immediately",
          "Press Stop, review the preview and download the video",
        ],
        faq: [
          {
            q: "Is the recording uploaded?",
            a: "No. The browser encodes the video in this tab and keeps it in memory until you download it. Nothing leaves the device.",
          },
          {
            q: "Why is there no sound?",
            a: "System audio depends on the browser and the selected surface. Choose a tab with audio sharing enabled when your browser offers it; the receipt says whether an audio track was captured.",
          },
          {
            q: "Can I record for longer than the limit?",
            a: "Set Stop after to 0 and press Stop yourself. The browser keeps recording while the tab is visible; a hidden tab may be throttled.",
          },
        ],
      },
    },
    {
      slug: "webcam-photo",
      name: "Webcam Photo",
      description:
        "Take a still photo with your webcam, review the frame and download a PNG or JPEG.",
      category: "images",
      keywords: ["webcam photo", "take a photo", "camera snapshot", "webcam capture", "selfie"],
      locked: { mode: "photo" },
      defaults: { mirror: DEFAULT_MIRROR, photoFormat: DEFAULT_PHOTO_FORMAT },
      copy: {
        example: "A 1280 × 720 camera frame → photo.png",
        howTo: [
          "Allow camera access when the browser asks",
          "Press Start camera and frame yourself in the preview",
          "Press Take photo, then download the still",
        ],
        faq: [
          {
            q: "Where does the photo go?",
            a: "It is drawn from the live camera frame into this tab and held in memory until you download it. No photo is uploaded or stored.",
          },
          {
            q: "Why does the preview look mirrored?",
            a: "Mirror preview flips the live image so it feels like a mirror. The saved photo uses the same flip; turn it off for a matching, unmirrored frame.",
          },
          {
            q: "Which format should I choose?",
            a: "PNG keeps the frame lossless and is best for screens or text. JPEG is smaller for portraits and camera noise.",
          },
        ],
      },
    },
    {
      slug: "webcam-recorder",
      name: "Webcam Recorder",
      description: "Record a webcam clip with sound in your browser and download the video file.",
      category: "media",
      keywords: [
        "webcam recorder",
        "record webcam",
        "camera video",
        "record video message",
        "webcam clip",
      ],
      locked: { mode: "webcam" },
      defaults: {
        duration: 0,
        audio: DEFAULT_AUDIO,
        quality: DEFAULT_QUALITY,
        mirror: DEFAULT_MIRROR,
      },
      copy: {
        example: "A 30-second message → recording.webm",
        howTo: [
          "Allow camera and microphone access when asked",
          "Press Start and record your message",
          "Press Stop, then preview and download the clip",
        ],
        faq: [
          {
            q: "Does the video leave my device?",
            a: "No. The camera stream and the encoded file stay in this tab. Download it before closing the page.",
          },
          {
            q: "Can I record without a microphone?",
            a: "Yes. Turn Record audio off before starting; the browser then opens the camera only.",
          },
          {
            q: "Which format is saved?",
            a: "The browser chooses WebM or MP4 from what it can encode. The result card names the exact file and the receipt repeats the format.",
          },
        ],
      },
    },
  ],
})
