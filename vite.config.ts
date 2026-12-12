import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // relative asset paths, so the build works from any folder (GitHub Pages serves it under /<repo>/)
  base: command === 'build' ? './' : '/',
  server: { port: 5180, strictPort: true },
}));
