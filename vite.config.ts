import { defineConfig } from "vite"

export default defineConfig({
  build: {
    outDir: "./dist",
    target: "es2020",
    minify: false,
    sourcemap: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es", "cjs"],
      fileName: (format) => (format === "es" ? "index.js" : "index.cjs")
    },
    rolldownOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@solidguide\/grid($|\/)/],
      output: { banner: '"use client";' }
    }
  }
})
