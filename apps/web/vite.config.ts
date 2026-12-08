import { defineConfig } from "vite"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"

const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
}

// microsandbox.yml sets this to 0.0.0.0 so published ports can reach Vite.
const devHost = process.env.LITEUTILS_DEV_HOST ?? "localhost"

const workspacePackages = [
  "effect",
  "xstate",
  "@xstate/effect",
  "@liteutils/domain",
  "@liteutils/flow",
  "@liteutils/recipes",
  "@liteutils/services",
  "@liteutils/machines",
  "@liteutils/ui-bridge",
  "@liteutils/tools-catalog",
  "@liteutils/engine-data",
  "@liteutils/engine-text",
  "@liteutils/engine-image",
  "@liteutils/engine-pdf",
  "@liteutils/engine-media",
]

const localOnlyCsp = {
  name: "liteutils-local-only-csp",
  transformIndexHtml(html: string, context: { server?: unknown }) {
    if (context.server !== undefined) return html
    // `connect-src 'self'` is only for the lazy PDF security wasm asset. It
    // still forbids every third-party origin and every upload. WebAssembly
    // compilation needs `'wasm-unsafe-eval'`; `'unsafe-eval'` stays out.
    const policy =
      "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'"
    return html.replace(
      "</head>",
      `<meta http-equiv="Content-Security-Policy" content="${policy}" /></head>`,
    )
  },
}

/**
 * `@wasm-zoo/qpdf` ships the Emscripten glue as a classic script behind no
 * export map entry. Read the pinned file once here and append the single ES
 * export the adapter needs; nothing in `node_modules` is edited.
 */
const qpdfPackageRequire = createRequire(
  path.join(fileURLToPath(new URL(".", import.meta.url)), "../../packages/tools/package.json"),
)
const qpdfCorePath = path.join(
  path.dirname(qpdfPackageRequire.resolve("@wasm-zoo/qpdf/manifest.json")),
  "qpdf-core.js",
)
const qpdfCoreModule = {
  name: "liteutils-qpdf-core-module",
  resolveId(id: string) {
    return id === "virtual:liteutils-qpdf-core" ? `\0${id}` : null
  },
  load(id: string) {
    if (id !== "\0virtual:liteutils-qpdf-core") return null
    const code = readFileSync(qpdfCorePath, "utf8")
    return `${code}\nexport { createQpdfCore };\n`
  },
}

/**
 * A stack id is not known at build time, so its static shell is the inbox
 * page. The browser applies the id from `location.pathname`; the server state
 * only supplies the shell. Production hosts use the same rule from
 * `_redirects`.
 */
const stackDetailShell = {
  name: "liteutils-stack-detail-shell",
  configurePreviewServer(server: {
    middlewares: {
      use: (handler: (req: { url?: string }, res: unknown, next: () => void) => void) => void
    }
  }) {
    server.middlewares.use((req, _res, next) => {
      if (req.url !== undefined && /^\/stacks\/[^/?#]+\/?(\?|#|$)/.test(req.url)) {
        req.url = "/stacks/index.html"
      }
      next()
    })
  },
}

/**
 * A user recipe id is not known at build time. The editor's static shell is
 * `/recipes/new`; both edit aliases hydrate from it and read the id from the
 * browser path.
 */
const recipeEditShell = {
  name: "liteutils-recipe-edit-shell",
  configurePreviewServer(server: {
    middlewares: {
      use: (handler: (req: { url?: string }, res: unknown, next: () => void) => void) => void
    }
  }) {
    server.middlewares.use((req, _res, next) => {
      if (
        req.url !== undefined &&
        /^\/recipes\/(?:edit\/[^/?#]+|mine\/[^/?#]+\/edit)\/?(\?|#|$)/.test(req.url)
      ) {
        req.url = "/recipes/new/index.html"
      }
      next()
    })
  },
}

/**
 * A user recipe id is not known at build time. The run page hydrates from the
 * library's static shell and reads the id from `location.pathname`.
 */
const recipeRunShell = {
  name: "liteutils-recipe-run-shell",
  configurePreviewServer(server: {
    middlewares: {
      use: (handler: (req: { url?: string }, res: unknown, next: () => void) => void) => void
    }
  }) {
    server.middlewares.use((req, _res, next) => {
      if (req.url !== undefined && /^\/recipes\/mine\/[^/?#]+\/?(\?|#|$)/.test(req.url)) {
        req.url = "/recipes/index.html"
      }
      next()
    })
  },
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    htmlServer({
      entry: "/src/entry-server.ts",
    }),
    qpdfCoreModule,
    localOnlyCsp,
    stackDetailShell,
    recipeEditShell,
    recipeRunShell,
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Liteutils",
        short_name: "Liteutils",
        description: "Private browser tools. No uploads.",
        theme_color: "#F5F4F2",
        background_color: "#F5F4F2",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,svg,woff2,png}", "index.html"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /\.wasm$/,
            handler: "CacheFirst",
            options: {
              cacheName: "liteutils-wasm-v1",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: /\/tools\//,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "liteutils-tool-pages-v1" },
          },
        ],
      },
    }),
  ],
  worker: {
    // The pooled job host is `new Worker(new URL(...), { type: "module" })`.
    // ES output keeps its registry imports as normal chunks.
    format: "es",
    // A worker bundle has its own plugin container; the QPDF virtual module
    // must be resolvable there too.
    plugins: () => [qpdfCoreModule],
  },
  optimizeDeps: {
    // The QPDF glue needs the module-export transform above; prebundling
    // would hide it from the plugin in development.
    exclude: ["@wasm-zoo/qpdf"],
  },
  server: {
    host: devHost,
    headers: isolationHeaders,
  },
  preview: {
    host: devHost,
    headers: isolationHeaders,
  },
  ssr: {
    // effect/ui component libraries must resolve the same copy of `effect` as
    // the app when Vite bundles the server entry.
    noExternal: workspacePackages,
  },
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/.pnpm/xstate@") ||
            id.includes("node_modules/.pnpm/@xstate+effect@")
          ) {
            return "vendor-xstate"
          }
          if (id.includes("node_modules/.pnpm/effect@")) return "vendor-effect"
          return undefined
        },
      },
    },
  },
})
