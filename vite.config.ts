import { defineConfig } from 'vite'

export default defineConfig({
  // Allow the app to be loaded from the Even Realities App via local IP
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    outDir: 'dist',
    // Single-file output so the .ehpk bundle stays small
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
})
