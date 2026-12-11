import { execSync } from 'node:child_process'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

function appVersion(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD').toString().trim()
    const date = execSync("git show -s --format=%cd --date=format:'%Y-%m-%d %H:%M' HEAD")
      .toString()
      .trim()
    return `${sha} · ${date}`
  } catch {
    return 'dev'
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      // Workbox's default glob has no `woff2`; without it the webfont misses the offline precache.
      workbox: { globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'] },
      // Referenced only from index.html, so not precached automatically.
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Activity Tracker',
        short_name: 'Activities',
        description: 'Check off habits and time activities in one place.',
        display: 'standalone',
        start_url: '/',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        icons: [
          // The glyph already sits inside the 80% safe circle a maskable icon needs.
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  // Honour `PORT`; Vite otherwise picks its own when the default is taken.
  server: { port: Number(process.env.PORT) || 5173 },
  test: {
    environment: 'node',
    // DST rules differ by zone; pin one so date assertions mean the same everywhere.
    env: { TZ: 'America/Los_Angeles' },
    // Agent worktrees live in `.claude/worktrees`; without this every branch's tests run too.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
})
