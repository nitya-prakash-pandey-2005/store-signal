import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

/** Outside Jira there is no Forge bridge, so local previews use an in-memory one. */
export default defineConfig(({ command, mode }) => {
  const local = command === 'serve' || mode === 'preview';
  return {
    base: './',
    plugins: [react()],
    resolve: local ? { alias: { '@forge/bridge': here('./dev/bridge.js') } } : {},
    server: { fs: { allow: [here('../..')] } },
    build: { outDir: mode === 'preview' ? 'preview' : 'build', emptyOutDir: true },
  };
});
