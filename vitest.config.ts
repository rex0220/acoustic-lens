import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// テストは 2 つの環境で動かす。どちらも `npm test` の 1 回で動く（docs/architecture.md 5.14）
/** 1 つのテストの制限（ミリ秒）。範囲の端を全部計算するテストは 3 秒ほどかかり、混んだ機械や CI では、標準の 5 秒を超える */
const testTimeout = 180_000;
export default defineConfig({
  test: {
    projects: [
      {
        // エンジン・音の側・画面のモデルのテストは、DOM の無い Node.js の上で動かす（要件 ENG-01）
        test: { name: 'node', environment: 'node', testTimeout, include: ['tests/**/*.test.ts'] },
      },
      {
        // 画面を動かすテスト。happy-dom の上で動かす
        plugins: [react()],
        test: { name: 'dom', environment: 'happy-dom', testTimeout, include: ['tests/ui/**/*.test.tsx'], setupFiles: ['tests/ui/setup.ts'] },
      },
    ],
  },
});
