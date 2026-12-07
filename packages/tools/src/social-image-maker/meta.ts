import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_WIDTH = 1200
const DEFAULT_HEIGHT = 630
const DEFAULT_HEADLINE = "Make it clear."
const DEFAULT_SUBLINE = "A local-first social image, ready to share."
const DEFAULT_BACKGROUND = "#1D2B53"
const DEFAULT_BACKGROUND_END = "#3D5A80"
const DEFAULT_TEXT = "#F4F0E8"

/**
 * One job serves ten inventory pages. The nine platform presets lock the
 * width and height from the inventory; the mixed Social Image Maker preset
 * leaves both fields editable. Every other control stays available so a
 * locked size never takes away the text, colour or image choices.
 */
export const meta = defineMeta({
  id: "social-image-maker",
  kind: "job",
  icon: "share",
  fields: {
    width: F.number("Width", DEFAULT_WIDTH, {
      min: 16,
      max: 12_000,
      step: 1,
      unit: "px",
      group: "Canvas",
    }),
    height: F.number("Height", DEFAULT_HEIGHT, {
      min: 16,
      max: 12_000,
      step: 1,
      unit: "px",
      group: "Canvas",
    }),
    headline: F.text("Headline", DEFAULT_HEADLINE, {
      multiline: true,
      group: "Text",
      hint: "Long lines wrap inside the side padding.",
    }),
    subline: F.text("Supporting line", DEFAULT_SUBLINE, {
      multiline: true,
      group: "Text",
      hint: "Keep it short so the headline stays dominant.",
    }),
    textColor: F.color("Text colour", DEFAULT_TEXT, { group: "Text" }),
    backgroundStyle: F.choice(
      "Background",
      "gradient",
      [
        ["gradient", "Gradient"],
        ["solid", "Solid"],
      ],
      { control: "segmented", group: "Background" },
    ),
    background: F.color("Background colour", DEFAULT_BACKGROUND, { group: "Background" }),
    backgroundEnd: F.color("Gradient end", DEFAULT_BACKGROUND_END, {
      group: "Background",
      visibleWhen: { field: "backgroundStyle", is: ["gradient"] },
    }),
    angle: F.number("Gradient angle", 135, {
      min: 0,
      max: 360,
      step: 1,
      unit: "°",
      control: "slider",
      group: "Background",
      visibleWhen: { field: "backgroundStyle", is: ["gradient"] },
    }),
    fit: F.choice(
      "Photo fit",
      "cover",
      [
        ["cover", "Cover"],
        ["contain", "Contain"],
      ],
      {
        control: "segmented",
        group: "Photo",
        hint: "Cover fills the frame and crops; Contain keeps the whole photo visible.",
      },
    ),
    overlay: F.number("Photo overlay", 35, {
      min: 0,
      max: 80,
      step: 1,
      unit: "%",
      control: "slider",
      group: "Photo",
      hint: "Darkens a background photo so the text stays readable. Ignored with no photo.",
    }),
    align: F.choice(
      "Text align",
      "left",
      [
        ["left", "Left"],
        ["center", "Center"],
        ["right", "Right"],
      ],
      { control: "segmented", group: "Layout" },
    ),
    vertical: F.choice(
      "Text position",
      "middle",
      [
        ["top", "Top"],
        ["middle", "Middle"],
        ["bottom", "Bottom"],
      ],
      { control: "segmented", group: "Layout" },
    ),
    fontScale: F.number("Text scale", 100, {
      min: 50,
      max: 200,
      step: 5,
      unit: "%",
      control: "slider",
      group: "Layout",
    }),
    padding: F.number("Padding", 8, {
      min: 2,
      max: 16,
      step: 1,
      unit: "%",
      control: "slider",
      group: "Layout",
      hint: "Percentage of the shorter side, kept clear on every edge.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 0,
    max: 1,
  },
  sample: "image",
  primaryAction: "Generate image",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "instagram-post-image",
      name: "Instagram Post (1080×1080)",
      description:
        "Create a square 1080 by 1080 Instagram post with your own headline, colours and photo.",
      category: "social",
      keywords: [
        "instagram post",
        "1080x1080",
        "square post",
        "social image",
        "instagram template",
      ],
      defaults: {
        headline: "New drop, today.",
        subline: "A square post, ready to share.",
        background: "#1D2B53",
        backgroundEnd: "#E76F51",
      },
      locked: { width: 1080, height: 1080 },
      copy: {
        example: "no photo → instagram-post-image.png at 1080 × 1080",
        howTo: [
          "Leave the photo slot empty for a gradient, or drop an image to fill the square",
          "Edit the headline and supporting line",
          "Generate the PNG, then upload it to Instagram",
        ],
        faq: [
          {
            q: "What size is an Instagram post?",
            a: "A square feed post is 1080 by 1080 pixels. This preset locks that size so the export is already at the recommended dimensions.",
          },
          {
            q: "Should I use cover or contain for a portrait photo?",
            a: "Cover fills the square and crops the sides. Contain keeps the whole photo visible with the background colour around it.",
          },
        ],
      },
    },
    {
      slug: "instagram-story-image",
      name: "Instagram Story (1080×1920)",
      description:
        "Build a vertical 1080 by 1920 Instagram story with wrapped copy and an optional photo background.",
      category: "social",
      keywords: [
        "instagram story",
        "1080x1920",
        "story template",
        "vertical image",
        "social image",
      ],
      defaults: {
        headline: "Swipe up for more.",
        subline: "A vertical story, sized for the phone.",
        background: "#3D5A80",
        backgroundEnd: "#E76F51",
      },
      locked: { width: 1080, height: 1920 },
      copy: {
        example: "no photo → instagram-story-image.png at 1080 × 1920",
        howTo: [
          "Drop a photo for a full-bleed story, or keep the gradient",
          "Write a short headline that reads at arm's length",
          "Generate, then download the PNG",
        ],
        faq: [
          {
            q: "Will the text stay inside the safe area?",
            a: "The layout keeps a margin on every side, but Instagram's own controls still cover the top and bottom. Keep important words near the middle.",
          },
          {
            q: "Why is a story so tall?",
            a: "A 1080 by 1920 frame matches a phone screen. Cover fills that tall frame; Contain shows the whole photo with the background around it.",
          },
        ],
      },
    },
    {
      slug: "linkedin-banner-image",
      name: "LinkedIn Banner (1584×396)",
      description:
        "Design a 1584 by 396 LinkedIn profile banner with a headline that fits the wide crop.",
      category: "social",
      keywords: [
        "linkedin banner",
        "1584x396",
        "profile banner",
        "linkedin background",
        "social image",
      ],
      defaults: {
        headline: "Build with clarity.",
        subline: "A banner sized for your LinkedIn profile.",
        align: "center",
        background: "#1D2B53",
        backgroundEnd: "#2A6F97",
      },
      locked: { width: 1584, height: 396 },
      copy: {
        example: "no photo → linkedin-banner-image.png at 1584 × 396",
        howTo: [
          "Keep the headline short so the wide banner stays readable",
          "Add a photo if you want a full-width background",
          "Generate the PNG, then upload it to your profile",
        ],
        faq: [
          {
            q: "Where does LinkedIn place my profile photo?",
            a: "LinkedIn overlays the profile photo at the lower left of the banner. This preset centres the copy, so it stays clear of that area.",
          },
          {
            q: "What if my photo is taller than the banner?",
            a: "Cover crops the top and bottom to fill the wide frame. Contain keeps every pixel visible and fills the remaining space with the background.",
          },
        ],
      },
    },
    {
      slug: "linkedin-post-image",
      name: "LinkedIn Post (1200×627)",
      description:
        "Make a 1200 by 627 LinkedIn share image with a short headline and a colour background.",
      category: "social",
      keywords: ["linkedin post", "1200x627", "linkedin image", "share card", "social image"],
      defaults: {
        headline: "A concise update.",
        subline: "A share card sized for the LinkedIn feed.",
        background: "#22333B",
        backgroundEnd: "#5E8C61",
      },
      locked: { width: 1200, height: 627 },
      copy: {
        example: "no photo → linkedin-post-image.png at 1200 × 627",
        howTo: [
          "Write a headline with one clear idea",
          "Choose a gradient, a solid colour or a background photo",
          "Generate the PNG for your next LinkedIn post",
        ],
        faq: [
          {
            q: "Why 1200 by 627 pixels?",
            a: "That is the common link-preview ratio for LinkedIn. It gives a wide image without the cropping that a square post gets in the feed.",
          },
          {
            q: "Can I put a logo in the image?",
            a: "Drop a prepared image as the background and keep the headline short. The tool draws text over that image, but it does not place a separate logo layer.",
          },
        ],
      },
    },
    {
      slug: "og-image-maker",
      name: "Open Graph Image (1200×630)",
      description:
        "Create a 1200 by 630 Open Graph image that gives shared links a clear title card.",
      category: "developer",
      keywords: ["open graph image", "og image", "1200x630", "link preview", "social card"],
      defaults: {
        headline: "A link worth opening.",
        subline: "The preview card for a shared page.",
        background: "#1B263B",
        backgroundEnd: "#415A77",
      },
      locked: { width: 1200, height: 630 },
      copy: {
        example: "no photo → og-image-maker.png at 1200 × 630",
        howTo: [
          "Use the page title as the headline, or shorten it",
          "Add a background photo if the page has one",
          "Generate the PNG and point og:image at it",
        ],
        faq: [
          {
            q: "Where does an Open Graph image appear?",
            a: "Chat apps, social networks and search results use it as the preview for a shared link. The 1200 by 630 frame is the common wide ratio.",
          },
          {
            q: "Does this tool fetch my page?",
            a: "No. It only draws the text and colours you enter. It never requests a URL or reads metadata from a server.",
          },
        ],
      },
    },
    {
      slug: "social-image-maker",
      name: "Social Image Maker",
      description:
        "Build a social image at any size with wrapped text, a gradient or solid background and an optional photo.",
      category: "social",
      keywords: [
        "social image maker",
        "social media image",
        "custom image size",
        "graphic maker",
        "social card",
      ],
      copy: {
        example: "no photo → social-image-maker.png at 1200 × 630",
        howTo: [
          "Set the width and height for the placement you have in mind",
          "Pick a gradient or solid background, then add a photo if you have one",
          "Edit the text and generate the PNG",
        ],
        faq: [
          {
            q: "Which size should I choose?",
            a: "Start from a platform preset when you need an exact fit. This page leaves both dimensions open for a custom placement.",
          },
          {
            q: "Can I make a transparent background?",
            a: "The export is opaque. Solid and gradient fills both paint every pixel, so clear areas in a background photo are not preserved.",
          },
        ],
      },
    },
    {
      slug: "x-header-image",
      name: "X / Twitter Header (1500×500)",
      description:
        "Create a 1500 by 500 X header with a concise line and room for your profile photo.",
      category: "social",
      keywords: ["x header", "twitter header", "1500x500", "profile banner", "social image"],
      defaults: {
        headline: "Make the first line count.",
        subline: "A header sized for your X profile.",
        align: "center",
        background: "#0B132B",
        backgroundEnd: "#3A506B",
      },
      locked: { width: 1500, height: 500 },
      copy: {
        example: "no photo → x-header-image.png at 1500 × 500",
        howTo: [
          "Keep the headline clear of the profile photo area",
          "Choose a background or drop a wide photo",
          "Generate, then upload the header to X",
        ],
        faq: [
          {
            q: "What size is an X header?",
            a: "1500 by 500 pixels is the recommended upload size. This preset locks that frame so the wide crop stays predictable.",
          },
          {
            q: "Where should I keep the text?",
            a: "X places your profile photo at the lower left. The centred default keeps the copy clear of it, but check the crop before you publish.",
          },
        ],
      },
    },
    {
      slug: "x-post-image",
      name: "X / Twitter Post Image (1600×900)",
      description: "Make a 1600 by 900 X post image that fills the timeline with one clear idea.",
      category: "social",
      keywords: ["x post image", "twitter image", "1600x900", "timeline card", "social image"],
      defaults: {
        headline: "One idea, one image.",
        subline: "A 16:9 card for the timeline.",
        background: "#14213D",
        backgroundEnd: "#FCA311",
        textColor: "#F4F0E8",
      },
      locked: { width: 1600, height: 900 },
      copy: {
        example: "no photo → x-post-image.png at 1600 × 900",
        howTo: [
          "Write the single idea the post should land",
          "Add a photo or keep the gradient background",
          "Generate the PNG, then attach it to the post",
        ],
        faq: [
          {
            q: "What size is an X post image?",
            a: "1600 by 900 pixels gives a 16:9 image that X can show without cropping in most timelines.",
          },
          {
            q: "Does X compress the PNG?",
            a: "X may re-encode an upload. Starting from a sharp 1600 by 900 PNG keeps more detail than a small export, even after that pass.",
          },
        ],
      },
    },
    {
      slug: "youtube-banner-image",
      name: "YouTube Banner (2560×1440)",
      description:
        "Design a 2560 by 1440 YouTube channel banner with centred copy and an optional photo.",
      category: "social",
      keywords: ["youtube banner", "2560x1440", "channel art", "youtube header", "social image"],
      defaults: {
        headline: "Watch the next chapter.",
        subline: "A channel banner sized for every screen.",
        align: "center",
        background: "#1B1B1B",
        backgroundEnd: "#7A1F1F",
      },
      locked: { width: 2560, height: 1440 },
      copy: {
        example: "no photo → youtube-banner-image.png at 2560 × 1440",
        howTo: [
          "Keep the important words in the middle of the frame",
          "Add a photo for a full-width channel background",
          "Generate the PNG, then upload it in YouTube Studio",
        ],
        faq: [
          {
            q: "Why is the banner 2560 by 1440?",
            a: "That is YouTube's recommended upload size. Every device crops a different part, so the preset centres the copy where all screens show it.",
          },
          {
            q: "Will the outer edges be cropped?",
            a: "Yes. Use the edges for texture or colour and keep the headline in the middle so it survives the television, desktop and phone crops.",
          },
        ],
      },
    },
    {
      slug: "youtube-thumbnail-image",
      name: "YouTube Thumbnail (1280×720)",
      description:
        "Build a 1280 by 720 YouTube thumbnail with a bold headline, wrapped text and a photo background.",
      category: "social",
      keywords: [
        "youtube thumbnail",
        "1280x720",
        "video thumbnail",
        "thumbnail maker",
        "social image",
      ],
      defaults: {
        headline: "Start here.",
        subline: "A click-ready 16:9 thumbnail.",
        background: "#1F2937",
        backgroundEnd: "#B91C1C",
      },
      locked: { width: 1280, height: 720 },
      copy: {
        example: "no photo → youtube-thumbnail-image.png at 1280 × 720",
        howTo: [
          "Write a short headline that reads on a phone",
          "Drop a frame from the video if you have one",
          "Generate the PNG, then upload it as the thumbnail",
        ],
        faq: [
          {
            q: "What size is a YouTube thumbnail?",
            a: "1280 by 720 pixels is the standard 16:9 frame and stays below YouTube's 2 MB upload limit for this simple PNG.",
          },
          {
            q: "Can a thumbnail have a lot of text?",
            a: "YouTube allows it, but a few large words read better on a phone. Long lines wrap inside the side padding so the words stay inside the frame.",
          },
        ],
      },
    },
  ],
})
