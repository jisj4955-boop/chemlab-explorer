import { defineConfig } from 'vite';

/**
 * 代码分割：原来整站（含全部题库与 15 个章末实验数据）压成一个 2.2 MB 的 chunk，
 * 首屏必须一次下完。这里按"用不到的就不该跟首屏一起下"切成几组，浏览器可以并行下载、
 * 分开缓存；之后把考试页/实验页改成动态 import 时，这些组会自然变成按需加载。
 */
function manualChunks(id) {
  const path = id.replace(/\\/g, '/');
  if (path.includes('node_modules')) return 'vendor';
  if (path.includes('/src/data/')) {
    if (/(bank-|capstone-foundations|capstone-atomic|capstone-bonding|capstone-coordination)/.test(path)) return 'content-foundations';
    if (/(capstone-|merged-content)/.test(path)) return 'content-lessons';
    return 'content-misc';
  }
  if (path.includes('/src/ui/')) return 'ui';
  if (path.includes('/src/scene/')) return 'scene';
  return undefined;
}

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    watch: {
      ignored: ['**/.tools/**'],
    },
  },
  build: {
    rollupOptions: {
      output: { manualChunks },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
