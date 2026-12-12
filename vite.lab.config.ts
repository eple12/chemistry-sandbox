// Builds the headless lab for Node: dist-lab/lab.mjs (the API) and dist-lab/cli.mjs (the command line).
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: true,
    outDir: 'dist-lab',
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    rollupOptions: {
      input: { lab: 'src/api/index.ts', cli: 'src/api/cli.ts' },
      output: { format: 'es', entryFileNames: '[name].mjs', chunkFileNames: '[name].mjs' },
    },
  },
});
