import { defineConfig } from "vite"
import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite"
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

export default defineConfig({
  plugins: [
    htmlServer({
      entry: "/src/entry-server.ts",
    }),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Liteutils",
        short_name: "Liteutils",
        description: "Private browser tools. No uploads.",
        theme_color: "#0b0d12",
        background_color: "#0b0d12",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,svg,woff2}", "index.html"],
        navigateFallback: "/404.html",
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
