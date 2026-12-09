import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.MYHUST_BASE || './',
  server: {
    watch: { ignored: ['**/.local/**', '**/.impeccable/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local/**', '**/.impeccable/**'] },
  },
});
