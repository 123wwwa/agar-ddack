"use strict";

const js = require("@eslint/js");
const next = require("@next/eslint-plugin-next");
const reactHooks = require("eslint-plugin-react-hooks");
const globals = require("globals");

module.exports = [
    { ignores: ["**/node_modules/", "**/.next/", "**/data/"] },
    js.configs.recommended,
    {
        rules: {
            eqeqeq: "error",
            "no-var": "error",
            "prefer-const": "error",
            "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
        },
    },
    {
        files: ["**/*.js"],
        ignores: ["client/**"],
        languageOptions: { sourceType: "commonjs", globals: globals.node },
    },
    {
        files: ["client/**/*.js"],
        languageOptions: {
            sourceType: "module",
            globals: { ...globals.browser, process: "readonly", Buffer: "readonly" },
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { "@next/next": next, "react-hooks": reactHooks },
        settings: { next: { rootDir: "client" } },
        rules: {
            ...next.configs.recommended.rules,
            ...next.configs["core-web-vitals"].rules,
            ...reactHooks.configs.recommended.rules,
        },
    },
];
