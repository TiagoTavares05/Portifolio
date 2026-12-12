/**
 * UI — Texto com marcação mínima (<strong>, <em>, <code>, <br>) sem usar innerHTML.
 *
 * As traduções têm negrito/código, mas montar HTML a partir de strings abre espaço para XSS
 * e é bloqueado pela CSP com Trusted Types. Aqui o texto é tokenizado e os nós são criados um a um:
 * qualquer outra tag vira texto literal, então nem um dicionário adulterado injeta script.
 */
const ALLOWED_TAGS = new Set(["strong", "em", "code", "br"]);
const TAG_PATTERN = /<(\/?)([a-z]+)\s*\/?>/gi;
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

export function decodeEntities(text: string): string {
    return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name] ?? "");
}

export interface RichToken {
    type: "text" | "open" | "close" | "void";
    value: string;
}

/** Quebra a string em tokens; tags fora da lista viram texto. */
export function tokenize(source: string): RichToken[] {
    const tokens: RichToken[] = [];
    let last = 0;
    for (const match of source.matchAll(TAG_PATTERN)) {
        const [raw, slash, rawName] = match;
        const name = (rawName ?? "").toLowerCase();
        const index = match.index ?? 0;
        if (!ALLOWED_TAGS.has(name)) continue;
        if (index > last) tokens.push({ type: "text", value: source.slice(last, index) });
        if (name === "br") tokens.push({ type: "void", value: name });
        else tokens.push({ type: slash ? "close" : "open", value: name });
        last = index + raw.length;
    }
    if (last < source.length) tokens.push({ type: "text", value: source.slice(last) });
    return tokens;
}

/** Substitui o conteúdo de `target` pelo texto rico, criando só elementos permitidos. */
export function renderRichText(target: Element, source: string): void {
    const doc = target.ownerDocument;
    const fragment = doc.createDocumentFragment();
    const stack: Node[] = [fragment];
    const current = (): Node => stack[stack.length - 1] ?? fragment;

    for (const token of tokenize(source)) {
        if (token.type === "text") {
            current().appendChild(doc.createTextNode(decodeEntities(token.value)));
        } else if (token.type === "void") {
            current().appendChild(doc.createElement(token.value));
        } else if (token.type === "open") {
            const el = doc.createElement(token.value);
            current().appendChild(el);
            stack.push(el);
        } else if (stack.length > 1 && (current() as Element).localName === token.value) {
            stack.pop();
        }
    }
    target.replaceChildren(fragment);
}
