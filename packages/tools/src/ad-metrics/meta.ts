import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_SPEND = 1000
const DEFAULT_CLICKS = 50
const DEFAULT_IMPRESSIONS = 20000
const DEFAULT_CONVERSIONS = 4
const DEFAULT_REVENUE = 4000

const CURRENCY_OPTIONS = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["INR", "Indian rupee"],
] as const

const currencyField = F.choice("Currency", "USD", CURRENCY_OPTIONS, { control: "select" })

export const meta = defineMeta({
  id: "ad-metrics",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    mode: F.choice("Metric", "cpc", [
      ["cpc", "Cost per click"],
      ["cpm", "Cost per 1,000 impressions"],
      ["ctr", "Click-through rate"],
      ["roas", "Return on ad spend"],
      ["conversion", "Conversion rate"],
    ]),
    spend: F.number("Ad spend", DEFAULT_SPEND, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
      hint: "In the selected currency.",
      visibleWhen: { field: "mode", is: ["cpc", "cpm", "roas"] },
    }),
    clicks: F.number("Clicks", DEFAULT_CLICKS, {
      min: 0,
      max: 1_000_000_000,
      step: 1,
      visibleWhen: { field: "mode", is: ["cpc", "ctr", "conversion"] },
    }),
    impressions: F.number("Impressions", DEFAULT_IMPRESSIONS, {
      min: 0,
      max: 1_000_000_000,
      step: 1,
      visibleWhen: { field: "mode", is: ["cpm", "ctr"] },
    }),
    conversions: F.number("Conversions", DEFAULT_CONVERSIONS, {
      min: 0,
      max: 1_000_000_000,
      step: 1,
      visibleWhen: { field: "mode", is: ["conversion"] },
    }),
    revenue: F.number("Revenue from ads", DEFAULT_REVENUE, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
      hint: "In the selected currency.",
      visibleWhen: { field: "mode", is: ["roas"] },
    }),
    currency: currencyField,
  },
  presets: [
    {
      slug: "cpc-calculator",
      name: "CPC Calculator",
      description: "Find the cost per click from campaign spend and the clicks it received.",
      category: "business",
      keywords: ["cpc calculator", "cost per click", "ppc cost", "paid search cost", "ad spend"],
      locked: { mode: "cpc" },
      defaults: { spend: DEFAULT_SPEND, clicks: DEFAULT_CLICKS, currency: "USD" },
      copy: {
        example: "$1,000 spend and 50 clicks → $20.00 per click",
        howTo: [
          "Enter the ad spend and the clicks from the same report",
          "Choose the currency",
          "Read the cost per click, then compare the table at other click counts",
        ],
        faq: [
          {
            q: "What counts as a click?",
            a: "Use the click count from the same report and date range as the spend. Platforms count clicks differently and filter some invalid clicks, so this page does not adjust the number for you.",
          },
          {
            q: "Why does zero clicks return a notice?",
            a: "Cost per click divides spend by clicks. Zero clicks would make the result undefined, so the page asks for at least one click instead of showing NaN or Infinity.",
          },
          {
            q: "How is money rounded?",
            a: "Money uses the selected currency's standard two decimal places. A per-click cost below one cent keeps six significant digits, so a small cost is not rounded to $0.00.",
          },
        ],
      },
    },
    {
      slug: "cpm-calculator",
      name: "CPM Calculator",
      description: "Work out the cost of 1,000 ad impressions from spend and impressions.",
      category: "business",
      keywords: [
        "cpm calculator",
        "cost per mille",
        "cost per 1,000 impressions",
        "ad impressions",
        "media cost",
      ],
      locked: { mode: "cpm" },
      defaults: { spend: DEFAULT_SPEND, impressions: DEFAULT_IMPRESSIONS, currency: "USD" },
      copy: {
        example: "$1,000 spend and 20,000 impressions → $50.00 CPM",
        howTo: [
          "Enter the ad spend and the impressions it bought",
          "Choose the currency",
          "Read the cost per 1,000 impressions and the cost of a single impression",
        ],
        faq: [
          {
            q: "Does CPM mean cost per million?",
            a: "No. CPM is cost per mille, or cost per 1,000 impressions. A $50 CPM means $50 for every 1,000 times the ad was served.",
          },
          {
            q: "Which impressions should I enter?",
            a: "Use the impressions reported for the same campaign and date range as the spend. Viewable impressions and served impressions are different counts, so do not mix them.",
          },
          {
            q: "Why is a small CPM shown with extra decimals?",
            a: "Money normally uses two decimal places. A per-1,000-impression cost below one cent keeps six significant digits so it is not silently rounded to zero.",
          },
        ],
      },
    },
    {
      slug: "ctr-calculator",
      name: "CTR Calculator",
      description:
        "Measure click-through rate from clicks and impressions, with common-rate examples.",
      category: "business",
      keywords: [
        "ctr calculator",
        "click-through rate",
        "clicks per impression",
        "ad engagement",
        "impressions",
      ],
      locked: { mode: "ctr" },
      defaults: { clicks: DEFAULT_CLICKS, impressions: DEFAULT_IMPRESSIONS },
      copy: {
        example: "50 clicks from 20,000 impressions → 0.25% CTR",
        howTo: [
          "Enter the clicks and impressions from the same report",
          "Read the click-through rate first",
          "Use the table to see how many clicks common rates would need",
        ],
        faq: [
          {
            q: "Can clicks be higher than impressions?",
            a: "Not in a single report: a click requires an impression. If clicks exceed impressions, the page returns a notice instead of a rate above 100%.",
          },
          {
            q: "How is the rate rounded?",
            a: "Rates use up to four decimal places. A rate below 0.01% keeps six significant digits so a small but real click-through rate is not shown as zero.",
          },
          {
            q: "Is a higher CTR always better?",
            a: "Not necessarily. It depends on the placement and the audience. This page reports the arithmetic of the numbers you enter and does not set a benchmark.",
          },
        ],
      },
    },
    {
      slug: "roas-calculator",
      name: "ROAS Calculator",
      description: "Compare ad revenue with ad spend to find return on ad spend and net return.",
      category: "business",
      keywords: [
        "roas calculator",
        "return on ad spend",
        "ad revenue",
        "advertising return",
        "campaign profit",
      ],
      locked: { mode: "roas" },
      defaults: { spend: DEFAULT_SPEND, revenue: DEFAULT_REVENUE, currency: "USD" },
      copy: {
        example: "$4,000 revenue on $1,000 spend → 4× ROAS and $3,000 net",
        howTo: [
          "Enter the ad spend and the revenue attributed to those ads",
          "Choose the currency",
          "Read ROAS first, then the net return and ROI",
        ],
        faq: [
          {
            q: "Is ROAS the same as profit?",
            a: "No. ROAS is revenue divided by ad spend. Profit also subtracts the cost of the goods, fulfilment, fees and other costs, so a 4× ROAS can still be unprofitable.",
          },
          {
            q: "Why does zero spend return a notice?",
            a: "ROAS divides revenue by spend. Zero spend would make the result undefined, so the page asks for spend above zero instead of showing Infinity.",
          },
          {
            q: "How are the figures rounded?",
            a: "Revenue and spend use the selected currency's standard two decimal places. ROAS uses up to four decimal places, and a value below 0.01 keeps six significant digits.",
          },
        ],
      },
    },
    {
      slug: "conversion-rate",
      name: "Conversion Rate Calculator",
      description: "Turn conversions and clicks into a conversion rate and clicks per conversion.",
      category: "business",
      keywords: [
        "conversion rate calculator",
        "conversions per click",
        "cvr",
        "campaign conversions",
        "conversion rate",
      ],
      locked: { mode: "conversion" },
      defaults: { clicks: DEFAULT_CLICKS, conversions: DEFAULT_CONVERSIONS },
      copy: {
        example: "4 conversions from 50 clicks → 8% conversion rate",
        howTo: [
          "Enter the conversions and clicks from the same report",
          "Read the conversion rate first",
          "Use the clicks-per-conversion figure to plan the next campaign",
        ],
        faq: [
          {
            q: "What should I use as the denominator?",
            a: "This page divides conversions by clicks. If your platform reports sessions or visitors instead, enter that count as clicks so the numerator and denominator cover the same people.",
          },
          {
            q: "Can conversions be higher than clicks?",
            a: "No. One click can produce more than one conversion in some reports, but that makes a rate above 100% misleading. The page returns a notice and asks you to check the counts.",
          },
          {
            q: "How is the rate rounded?",
            a: "Rates use up to four decimal places. A rate below 0.01% keeps six significant digits so a small conversion rate is not shown as zero.",
          },
        ],
      },
    },
  ],
})
