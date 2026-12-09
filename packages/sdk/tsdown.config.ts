import { defineConfig } from "tsdown"

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  tsconfig: "tsconfig.build.json",
  dts: true,
  clean: true,
  deps: {
    // Ship the shared contracts inside the SDK; keep Effect as a dependency.
    alwaysBundle: ["@lamatic/shared"],
    neverBundle: [/^effect(\/.*)?$/]
  }
})
