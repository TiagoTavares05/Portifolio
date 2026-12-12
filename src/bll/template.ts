/**
 * BLL — Substitui marcadores {chave} por valores.
 * interpolate("Olá {name}", { name: "Ana" }) → "Olá Ana"
 */
export type TemplateParams = Readonly<Record<string, string | number>>;

export function interpolate(template: string, params: TemplateParams = {}): string {
    return String(template).replace(/\{(\w+)\}/g, (match, key: string) =>
        Object.hasOwn(params, key) ? String(params[key]) : match
    );
}
