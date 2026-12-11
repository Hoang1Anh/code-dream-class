import { resolve } from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig, externalizeDepsPlugin } from "electron-vite"

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()], resolve: { alias: { "@shared": resolve("src/shared") } } },
  preload: {
    plugins: [externalizeDepsPlugin()], resolve: { alias: { "@shared": resolve("src/shared") } },
    // giaoVien: preload của cửa sổ chế độ giáo viên (web QLTT)
    build: { rollupOptions: { input: { index: resolve("src/preload/index.ts"), giaoVien: resolve("src/preload/giaoVien.ts") } } },
  },
  renderer: {
    resolve: { alias: { "@shared": resolve("src/shared") } },
    plugins: [react()],
  },
})
