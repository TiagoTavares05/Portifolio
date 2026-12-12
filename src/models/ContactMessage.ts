/** Model — Mensagem enviada pelo formulário de contato, com regras de validação. */
export const ContactErrors = Object.freeze({
    NAME_REQUIRED: "nameRequired",
    NAME_TOO_LONG: "nameTooLong",
    MESSAGE_REQUIRED: "messageRequired",
    MESSAGE_TOO_LONG: "messageTooLong",
} as const);

export type ContactErrorCode = (typeof ContactErrors)[keyof typeof ContactErrors];

export interface ContactInput {
    name?: unknown;
    message?: unknown;
}

export class ContactMessage {
    static readonly NAME_MAX_LENGTH = 80;
    static readonly MESSAGE_MAX_LENGTH = 1000;
    static readonly Errors = ContactErrors;

    readonly name: string;
    readonly message: string;

    constructor({ name = "", message = "" }: ContactInput = {}) {
        this.name = String(name ?? "").trim().replace(/\s+/g, " ");
        this.message = String(message ?? "").trim();
        Object.freeze(this);
    }

    /** Códigos de erro (vazio quando válida). */
    validate(): ContactErrorCode[] {
        const { Errors, NAME_MAX_LENGTH, MESSAGE_MAX_LENGTH } = ContactMessage;
        const errors: ContactErrorCode[] = [];
        if (!this.name) errors.push(Errors.NAME_REQUIRED);
        else if (this.name.length > NAME_MAX_LENGTH) errors.push(Errors.NAME_TOO_LONG);
        if (!this.message) errors.push(Errors.MESSAGE_REQUIRED);
        else if (this.message.length > MESSAGE_MAX_LENGTH) errors.push(Errors.MESSAGE_TOO_LONG);
        return errors;
    }

    get isValid(): boolean {
        return this.validate().length === 0;
    }
}
