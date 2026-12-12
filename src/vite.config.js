import { defineConfig } from 'vite';
export default defineConfig({
  base: process.env.MYHUST_BASE || './',
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/**'] } },
});
