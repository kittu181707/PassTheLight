import js from "@eslint/js";
import ts from "typescript-eslint";
import globals from "globals";
export default [
  { ignores: ["**/dist/**", "**/cdk.out/**", "**/node_modules/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ["**/*.mjs"], languageOptions: { globals: globals.node } },
];
