import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// The guide for AI agents (public/llms.txt, made by `npm run lab -- guide`) is also put in the page, hidden
// from people, so an agent that is only given the link reads it without a second request.
const agentGuide = () => ({
  name: 'agent-guide',
  transformIndexHtml: (html: string) => {
    const guide = readFileSync('public/llms.txt', 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return html.replace('<!--AGENT_GUIDE-->', () => guide);
  },
});

export default defineConfig(({ command }) => ({
  plugins: [react(), agentGuide()],
  // relative asset paths, so the build works from any folder (GitHub Pages serves it under /<repo>/)
  base: command === 'build' ? './' : '/',
  server: { port: 5180, strictPort: true },
}));
