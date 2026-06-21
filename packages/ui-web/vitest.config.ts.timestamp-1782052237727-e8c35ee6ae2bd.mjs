// vitest.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "file:///home/user/Neuron-Platform-/node_modules/.pnpm/vitest@2.1.9_@types+node@22.19.21_jsdom@25.0.1/node_modules/vitest/dist/config.js";
var __vite_injected_original_import_meta_url = "file:///home/user/Neuron-Platform-/packages/ui-web/vitest.config.ts";
var fromHere = (p) => fileURLToPath(new URL(p, __vite_injected_original_import_meta_url));
var vitest_config_default = defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    // Guarantee a single React instance across alias-resolved workspace source.
    deps: { optimizer: { web: { include: ["react", "react-dom"] } } },
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Resolve workspace packages from source — no build step needed for tests.
    alias: [
      { find: "@anvaya/contracts/fixtures", replacement: fromHere("../contracts/fixtures/index.ts") },
      { find: "@anvaya/contracts", replacement: fromHere("../contracts/src/index.ts") },
      { find: "@anvaya/design-tokens", replacement: fromHere("../design-tokens/src/index.ts") },
      { find: "@anvaya/ui-core", replacement: fromHere("../ui-core/src/index.ts") }
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.ts", "src/**/*.tsx"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.test.tsx",
        "src/**/*.stories.tsx",
        "src/index.ts"
      ]
    }
  }
});
export {
  vitest_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZXN0LmNvbmZpZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIi9ob21lL3VzZXIvTmV1cm9uLVBsYXRmb3JtLS9wYWNrYWdlcy91aS13ZWJcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZmlsZW5hbWUgPSBcIi9ob21lL3VzZXIvTmV1cm9uLVBsYXRmb3JtLS9wYWNrYWdlcy91aS13ZWIvdml0ZXN0LmNvbmZpZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vaG9tZS91c2VyL05ldXJvbi1QbGF0Zm9ybS0vcGFja2FnZXMvdWktd2ViL3ZpdGVzdC5jb25maWcudHNcIjtpbXBvcnQgeyBmaWxlVVJMVG9QYXRoIH0gZnJvbSAnbm9kZTp1cmwnO1xuaW1wb3J0IHsgZGVmaW5lQ29uZmlnIH0gZnJvbSAndml0ZXN0L2NvbmZpZyc7XG5cbmNvbnN0IGZyb21IZXJlID0gKHA6IHN0cmluZykgPT4gZmlsZVVSTFRvUGF0aChuZXcgVVJMKHAsIGltcG9ydC5tZXRhLnVybCkpO1xuXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICB0ZXN0OiB7XG4gICAgZW52aXJvbm1lbnQ6ICdqc2RvbScsXG4gICAgZ2xvYmFsczogdHJ1ZSxcbiAgICBzZXR1cEZpbGVzOiBbJy4vdGVzdC9zZXR1cC50cyddLFxuICAgIC8vIEd1YXJhbnRlZSBhIHNpbmdsZSBSZWFjdCBpbnN0YW5jZSBhY3Jvc3MgYWxpYXMtcmVzb2x2ZWQgd29ya3NwYWNlIHNvdXJjZS5cbiAgICBkZXBzOiB7IG9wdGltaXplcjogeyB3ZWI6IHsgaW5jbHVkZTogWydyZWFjdCcsICdyZWFjdC1kb20nXSB9IH0gfSxcbiAgICBpbmNsdWRlOiBbJ3NyYy8qKi8qLnRlc3QudHMnLCAnc3JjLyoqLyoudGVzdC50c3gnXSxcbiAgICAvLyBSZXNvbHZlIHdvcmtzcGFjZSBwYWNrYWdlcyBmcm9tIHNvdXJjZSBcdTIwMTQgbm8gYnVpbGQgc3RlcCBuZWVkZWQgZm9yIHRlc3RzLlxuICAgIGFsaWFzOiBbXG4gICAgICB7IGZpbmQ6ICdAYW52YXlhL2NvbnRyYWN0cy9maXh0dXJlcycsIHJlcGxhY2VtZW50OiBmcm9tSGVyZSgnLi4vY29udHJhY3RzL2ZpeHR1cmVzL2luZGV4LnRzJykgfSxcbiAgICAgIHsgZmluZDogJ0BhbnZheWEvY29udHJhY3RzJywgcmVwbGFjZW1lbnQ6IGZyb21IZXJlKCcuLi9jb250cmFjdHMvc3JjL2luZGV4LnRzJykgfSxcbiAgICAgIHsgZmluZDogJ0BhbnZheWEvZGVzaWduLXRva2VucycsIHJlcGxhY2VtZW50OiBmcm9tSGVyZSgnLi4vZGVzaWduLXRva2Vucy9zcmMvaW5kZXgudHMnKSB9LFxuICAgICAgeyBmaW5kOiAnQGFudmF5YS91aS1jb3JlJywgcmVwbGFjZW1lbnQ6IGZyb21IZXJlKCcuLi91aS1jb3JlL3NyYy9pbmRleC50cycpIH0sXG4gICAgXSxcbiAgICBjb3ZlcmFnZToge1xuICAgICAgcHJvdmlkZXI6ICd2OCcsXG4gICAgICByZXBvcnRlcjogWyd0ZXh0JywgJ2xjb3YnXSxcbiAgICAgIGluY2x1ZGU6IFsnc3JjLyoqLyoudHMnLCAnc3JjLyoqLyoudHN4J10sXG4gICAgICBleGNsdWRlOiBbXG4gICAgICAgICdzcmMvKiovKi50ZXN0LnRzJyxcbiAgICAgICAgJ3NyYy8qKi8qLnRlc3QudHN4JyxcbiAgICAgICAgJ3NyYy8qKi8qLnN0b3JpZXMudHN4JyxcbiAgICAgICAgJ3NyYy9pbmRleC50cycsXG4gICAgICBdLFxuICAgIH0sXG4gIH0sXG59KTtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBdVQsU0FBUyxxQkFBcUI7QUFDclYsU0FBUyxvQkFBb0I7QUFEbUssSUFBTSwyQ0FBMkM7QUFHalAsSUFBTSxXQUFXLENBQUMsTUFBYyxjQUFjLElBQUksSUFBSSxHQUFHLHdDQUFlLENBQUM7QUFFekUsSUFBTyx3QkFBUSxhQUFhO0FBQUEsRUFDMUIsTUFBTTtBQUFBLElBQ0osYUFBYTtBQUFBLElBQ2IsU0FBUztBQUFBLElBQ1QsWUFBWSxDQUFDLGlCQUFpQjtBQUFBO0FBQUEsSUFFOUIsTUFBTSxFQUFFLFdBQVcsRUFBRSxLQUFLLEVBQUUsU0FBUyxDQUFDLFNBQVMsV0FBVyxFQUFFLEVBQUUsRUFBRTtBQUFBLElBQ2hFLFNBQVMsQ0FBQyxvQkFBb0IsbUJBQW1CO0FBQUE7QUFBQSxJQUVqRCxPQUFPO0FBQUEsTUFDTCxFQUFFLE1BQU0sOEJBQThCLGFBQWEsU0FBUyxnQ0FBZ0MsRUFBRTtBQUFBLE1BQzlGLEVBQUUsTUFBTSxxQkFBcUIsYUFBYSxTQUFTLDJCQUEyQixFQUFFO0FBQUEsTUFDaEYsRUFBRSxNQUFNLHlCQUF5QixhQUFhLFNBQVMsK0JBQStCLEVBQUU7QUFBQSxNQUN4RixFQUFFLE1BQU0sbUJBQW1CLGFBQWEsU0FBUyx5QkFBeUIsRUFBRTtBQUFBLElBQzlFO0FBQUEsSUFDQSxVQUFVO0FBQUEsTUFDUixVQUFVO0FBQUEsTUFDVixVQUFVLENBQUMsUUFBUSxNQUFNO0FBQUEsTUFDekIsU0FBUyxDQUFDLGVBQWUsY0FBYztBQUFBLE1BQ3ZDLFNBQVM7QUFBQSxRQUNQO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQ0YsQ0FBQzsiLAogICJuYW1lcyI6IFtdCn0K
