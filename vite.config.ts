import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serve em /basslab-studio/. Cloudflare Pages (CF_PAGES=1), dev local e
// prévias servem na raiz. VITE_BASE força outro valor se precisar.
const base = process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/basslab-studio/' : '/');

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['@coderline/alphatab'],
  },
});
