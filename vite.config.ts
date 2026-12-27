import { defineConfig } from "vite";
import themeV3 from "./vite-theme-v3";

export default defineConfig({
  base: "/student-excellence-bank/",
  plugins: [themeV3()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
