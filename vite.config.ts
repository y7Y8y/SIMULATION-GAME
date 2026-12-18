import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Base relative : le jeu doit fonctionner servi depuis un sous-dossier (GitHub Pages)
  // et depuis n'importe quel hébergeur statique.
  base: './',
  server: { allowedHosts: true },
  preview: { allowedHosts: true, host: '0.0.0.0' },
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
