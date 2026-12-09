import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Alchemy's `Cloudflare.Website.Vite` adds its own Cloudflare plugin on build
// and in `alchemy dev`, so no Cloudflare plugin is configured here.
export default defineConfig({
  plugins: [react(), tailwindcss()]
})
