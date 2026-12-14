import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/db-up.global-setup.ts'],
    // Fayllar rollarni vaqtincha o'zgartiradi (boshlang'ich sozlash rejimi butun bazaga bog'liq) — ketma-ket
    fileParallelism: false,
  },
});
