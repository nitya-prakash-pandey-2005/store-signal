import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// The hero map imports the app's own sample chain from ../src/data, so the site and the app never disagree.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5180, fs: { allow: [here('..')] } },
  build: { outDir: 'dist', emptyOutDir: true },
});
