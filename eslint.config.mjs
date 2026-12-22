import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __dirname = dirname(fileURLToPath(import.meta.url));

const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "dist/**",
      "release/**",
      "build/**",
      "out/**",
      // Workspace packages / git submodules are linted in their own repos.
      "packages/**",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
];

export default eslintConfig;
