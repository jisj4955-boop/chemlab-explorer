import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    watch: {
      ignored: ['**/.tools/**'],
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
