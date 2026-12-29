/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 결과물은 JS·CSS가 모두 들어간 HTML 한 개(dist/index.html). 브라우저 템플릿이자 앱 화면
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // CSS 압축기가 속성 순서를 바꿔 font 단축 속성이 font-variant-numeric을 덮어씀. 손으로 쓴 그대로 둠
  build: { cssMinify: false },
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  test: { environment: 'node' },
});
