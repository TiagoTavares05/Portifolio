import { ContactMessage, type ContactErrorCode, type ContactInput } from "../models/ContactMessage";
import { interpolate } from "./template";

export type ContactResult = { ok: true; url: string } | { ok: false; errors: ContactErrorCode[] };

/** BLL — Regras do contato: valida a mensagem e monta o link do WhatsApp. */
export class ContactService {
    readonly #phoneNumber: string;

    /** @param phoneNumber Número com DDI, só dígitos (ex.: 5513...) */
    constructor({ phoneNumber }: { phoneNumber: unknown }) {
        const digits = String(phoneNumber ?? "").replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15) {
            throw new RangeError("ContactService: número de WhatsApp inválido.");
        }
        this.#phoneNumber = digits;
    }

    /** @param template Ex.: "Olá Tiago! Me chamo {name}. {message}" */
    prepare(input: ContactInput, template: string): ContactResult {
        const contact = new ContactMessage(input);
        const errors = contact.validate();
        if (errors.length > 0) return { ok: false, errors };

        const text = interpolate(template, { name: contact.name, message: contact.message });
        const url = `https://wa.me/${this.#phoneNumber}?text=${encodeURIComponent(text)}`;
        return { ok: true, url };
    }
}
