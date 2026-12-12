/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

/** `npm run preview` usa os mesmos cabeçalhos de segurança da Vercel (CSP, HSTS...), para testar igual à produção. */
function productionHeaders(): Record<string, string> {
    const config = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
        headers?: { source: string; headers: { key: string; value: string }[] }[];
    };
    const global = config.headers?.find((rule) => rule.source === "/(.*)")?.headers ?? [];
    return Object.fromEntries(
        global.filter(({ key }) => key !== "Strict-Transport-Security").map(({ key, value }) => [key, value.replace(" upgrade-insecure-requests;", "")])
    );
}

/**
 * Vite: `npm run dev` (localhost:5173) e `npm run build` (gera dist/ para a Vercel).
 * Em dev, /api/chat é encaminhado ao servidor Python local (scripts/dev_server.py, porta 3000).
 */
export default defineConfig({
    build: {
        target: "es2022",
        outDir: "dist",
        sourcemap: false,
        // Mantém fontes e imagens como arquivos (nada de data: inline), o que facilita o cache e a CSP.
        assetsInlineLimit: 0,
        modulePreload: { polyfill: false },
    },
    server: {
        port: 5173,
        strictPort: false,
        proxy: {
            "/api": { target: "http://127.0.0.1:3000", changeOrigin: false },
        },
    },
    preview: {
        port: 4173,
        headers: productionHeaders(),
        proxy: {
            "/api": { target: "http://127.0.0.1:3000", changeOrigin: false },
        },
    },
    test: {
        environment: "node",
        include: ["tests/**/*.test.ts"],
    },
});
