/**
 * Composition root do portfólio.
 * Monta as camadas: DAL (repositórios) → BLL (serviços) → UI (componentes).
 */
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/press-start-2p/400.css";
import "@fontsource/metal-mania/400.css";
import "./styles/styles.css";
import "./styles/backstage.css";

import site from "./data/site.json";
import pt from "./data/i18n/pt.json";
import en from "./data/i18n/en.json";
import { StaticDataSource } from "./dal/DataSource";
import { TranslationRepository } from "./dal/TranslationRepository";
import { SiteConfigRepository, type SiteConfig } from "./dal/SiteConfigRepository";
import { PreferencesRepository } from "./dal/PreferencesRepository";
import { I18nService } from "./bll/I18nService";
import { ContactService } from "./bll/ContactService";
import { ChatService } from "./bll/ChatService";
import type { Song } from "./bll/OcarinaSongbook";
import { DomTranslator } from "./ui/DomTranslator";
import type { Component } from "./ui/Component";
import { SoundEngine } from "./ui/audio/SoundEngine";
import { MobileMenu } from "./ui/components/MobileMenu";
import { ScrollSpy } from "./ui/components/ScrollSpy";
import { ScrollReveal } from "./ui/components/ScrollReveal";
import { ScrollProgress } from "./ui/components/ScrollProgress";
import { AmbientLight } from "./ui/components/AmbientLight";
import { CertificateViewer } from "./ui/components/CertificateViewer";
import { LanguageSwitcher } from "./ui/components/LanguageSwitcher";
import { SoundToggle } from "./ui/components/SoundToggle";
import { Typewriter } from "./ui/components/Typewriter";
import { GuitarStage } from "./ui/components/GuitarStage";
import { GameboyConsole } from "./ui/components/GameboyConsole";
import { SpotifyPlayer } from "./ui/components/SpotifyPlayer";
import { ContactForm } from "./ui/components/ContactForm";
import { ChatWidget } from "./ui/components/ChatWidget";
import { OcarinaPanel } from "./ui/components/OcarinaPanel";
import { MoonMode } from "./ui/components/MoonMode";
import { CrowdCelebration } from "./ui/components/CrowdCelebration";
import { StageLights } from "./ui/components/StageLights";

const dataSource = new StaticDataSource({
    "site.json": site,
    "i18n/pt.json": pt,
    "i18n/en.json": en,
});

const REVEAL_SELECTOR = [
    ".hero-content > *",
    ".section-header",
    ".sobre-caixa",
    ".cert-featured",
    ".cert-specialist",
    ".exp-card",
    ".habilidade-card",
    ".ai-specialties-bar",
    ".projetos-card",
    ".formulario-contato",
    ".backstage-pass",
].join(", ");

class PortfolioApp {
    readonly #doc: Document;
    readonly #components: Component<Element>[] = [];
    readonly #i18n: I18nService;
    readonly #translator: DomTranslator;
    readonly #siteConfig: SiteConfigRepository;
    readonly #sound: SoundEngine;

    constructor(doc: Document) {
        this.#doc = doc;
        const preferences = new PreferencesRepository();
        this.#siteConfig = new SiteConfigRepository(dataSource);
        this.#i18n = new I18nService({
            repository: new TranslationRepository(dataSource),
            preferences,
            navigatorLanguages: navigator.languages ?? [navigator.language],
        });
        this.#translator = new DomTranslator(doc, this.#i18n);
        this.#sound = new SoundEngine(preferences);
    }

    async start(): Promise<void> {
        const doc = this.#doc;
        doc.documentElement.classList.add("js");

        // 1) Componentes estruturais: não dependem de dados, montam imediatamente.
        const nav = doc.querySelector(".navegacao");
        this.#mount(nav, (el) => new MobileMenu(el, { i18n: this.#i18n }));
        this.#mount(nav, (el) => new ScrollSpy(el));
        this.#mount(doc.querySelector(".scroll-progress"), (el) => new ScrollProgress(el));
        this.#mount(doc.body, (el) => new ScrollReveal(el, { selector: REVEAL_SELECTOR }));
        this.#mount(doc.body, (el) => new AmbientLight(el));
        this.#mount(doc.getElementById("certModal"), (el) =>
            new CertificateViewer(el, { triggers: [...doc.querySelectorAll<HTMLElement>("[data-cert-open]")] })
        );
        const guitar = this.#mount(doc.querySelector(".guitar-stage"), (el) => new GuitarStage(el, { sound: this.#sound }));

        // 2) Dados (traduções + configuração) carregados em paralelo.
        this.#i18n.onChange(() => this.#translator.apply());
        const [, config] = await Promise.all([
            this.#i18n.init().catch((error: unknown) => console.warn("i18n indisponível; mantendo textos do HTML.", error)),
            this.#siteConfig.getConfig().catch((error: unknown): SiteConfig | null => {
                console.warn("Configuração do site indisponível.", error);
                return null;
            }),
        ]);
        this.#translator.apply();

        // 3) Componentes que dependem de textos/configuração.
        this.#mount(doc.querySelector(".lang-switch"), (el) => new LanguageSwitcher(el, { i18n: this.#i18n }));
        this.#mount(doc.querySelector(".sound-toggle"), (el) => new SoundToggle(el, { sound: this.#sound, i18n: this.#i18n }));
        this.#mount(doc.getElementById("typewriter"), (el) =>
            new Typewriter(el, { i18n: this.#i18n, intervalMs: config?.typewriter?.intervalMs })
        );
        this.#mount(doc.querySelector(".theme-gameboy"), (el) => new GameboyConsole(el, { i18n: this.#i18n }));
        this.#mount(doc.querySelector(".theme-spotify"), (el) => new SpotifyPlayer(el, { i18n: this.#i18n }));
        this.#mount(doc.getElementById("formulario"), (el) =>
            new ContactForm(el, { service: this.#createContactService(config), i18n: this.#i18n })
        );

        // 4) Easter eggs: ocarina → Lua (Zelda), torcida (SPFC) e bis (rock).
        const moon = this.#mount(doc.body, (el) => new MoonMode(el, { i18n: this.#i18n }));
        const crowd = this.#mount(doc.body, (el) => new CrowdCelebration(el, { i18n: this.#i18n }));
        const stage = this.#mount(doc.body, (el) => new StageLights(el));
        const onSong = (song: Song): void => {
            if (song.id === "moon") moon?.toggle();
            else if (song.id === "crowd") crowd?.celebrate();
            else if (song.id === "rock") {
                stage?.encore();
                guitar?.powerChord();
            }
        };
        this.#mount(doc.getElementById("ocarina"), (el) => new OcarinaPanel(el, { sound: this.#sound, i18n: this.#i18n, onSong }));

        // O agente roda numa Vercel Function (ou no servidor Python local via proxy do Vite).
        if (location.protocol.startsWith("http")) {
            this.#mount(doc.getElementById("chatWidget"), (el) => {
                el.hidden = false;
                doc.querySelectorAll<HTMLElement>("[data-chat-only]").forEach((node) => (node.hidden = false));
                return new ChatWidget(el, {
                    service: new ChatService(),
                    i18n: this.#i18n,
                    triggers: [...doc.querySelectorAll<HTMLElement>("[data-chat-open]")],
                });
            });
        }
    }

    #createContactService(config: SiteConfig | null): ContactService | null {
        try {
            return new ContactService({ phoneNumber: config?.contact?.whatsapp });
        } catch (error) {
            console.warn(error);
            return null;
        }
    }

    /** Monta o componente só se o elemento existir; uma falha isolada não derruba o resto. */
    #mount<C extends Component<Element>>(element: Element | null, factory: (el: HTMLElement) => C): C | null {
        if (!(element instanceof HTMLElement)) return null;
        try {
            const component = factory(element).mount();
            this.#components.push(component);
            return component;
        } catch (error) {
            console.error("Falha ao montar componente:", error);
            return null;
        }
    }
}

void new PortfolioApp(document).start();
