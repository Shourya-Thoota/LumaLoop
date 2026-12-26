import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// For `npm run dev`, set LUMALOOP_API_TARGET=http://127.0.0.1:3000 while `npm run start` runs
// to reach the account API. Without it, the site shows account sync as unavailable.
const apiTarget = process.env.LUMALOOP_API_TARGET;

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ? [process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS] : [],
    proxy: apiTarget ? { '/api': { target: apiTarget, changeOrigin: false } } : undefined,
  },
});
