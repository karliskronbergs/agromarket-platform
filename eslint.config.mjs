import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // scripts/ holds plain Node (CommonJS) helper scripts run with `node`.
  {
    files: ["scripts/**/*.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local throwaway screenshot/debug scripts (git-ignored) and the design
    // prototypes' bundled runtime -- not app code.
    "scratch-shots/**",
    "scratch-design-mockup/**",
    "design_handoff_v2/**",
  ]),
]);

export default eslintConfig;
