import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
    { ignores: ["dist/", "node_modules/", "api/", "public/", ".venv/"] },
    js.configs.recommended,
    ...tseslint.configs.strict,
    {
        languageOptions: { globals: { ...globals.browser, ...globals.node } },
        rules: {
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
            // Nunca montar HTML a partir de strings: tudo passa por textContent ou pelo sanitizador.
            "no-restricted-properties": [
                "error",
                { property: "innerHTML", message: "Use textContent ou sanitizeHtml()." },
                { property: "outerHTML", message: "Use textContent ou sanitizeHtml()." },
            ],
            "no-restricted-syntax": [
                "error",
                { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: "Use textContent ou sanitizeHtml()." },
                { selector: "CallExpression[callee.name='eval']", message: "eval é proibido." },
            ],
        },
    }
);
