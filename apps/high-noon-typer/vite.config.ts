import { defineConfig } from 'vite';

// three.js だけで 500KB を超えるため、警告の基準を上げておく
export default defineConfig({ build: { chunkSizeWarningLimit: 1200 } });
