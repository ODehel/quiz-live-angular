import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ErrorPage, ErrorVariantConfig } from "./error-page";
import { ErrorContext, ErrorService } from "../../../core/error/error.service";
import { stubIconIn } from "../icon/icon.test-helpers";
import { By } from "@angular/platform-browser";
import { IconStub } from "../icon/icon.stub";
import { Router } from "@angular/router";
import { Mock } from "vitest";
import { VariantConfigurationService } from "./variant-configuration.service";
import { AuthService } from "../../../core/authentication/auth.service";
import { PAGE_RELOADER } from "../../../core/page/page-reloader";

const VARIANT_SOURCE_TOKENS = [
    '--accent-primary',
    '--semantic-warning',
    '--semantic-danger',
    '--semantic-critical'
];

describe("ErrorPage", () => {
    let fixture: ComponentFixture<ErrorPage>;
    let mockRouter: { navigate: Mock };
    let sessionReady: boolean;
    let mockReloader: { reloadFromRoot: Mock };

    beforeEach(async () => {
        mockRouter = { navigate: vi.fn() };
        sessionReady = true;
        mockReloader = { reloadFromRoot: vi.fn() };
        await TestBed.configureTestingModule({
            providers: [
                { provide: Router, useValue: mockRouter },
                { provide: AuthService, useValue: { isReady: () => sessionReady } },
                { provide: PAGE_RELOADER, useValue: mockReloader }
            ]
        }).compileComponents();
        stubIconIn(ErrorPage);
        fixture = TestBed.createComponent(ErrorPage);
    });

    afterEach(() => {
        for (const token of VARIANT_SOURCE_TOKENS) {
            document.documentElement.style.removeProperty(token);
        }
    });

    it("renders nothing when there is no error", async () => {
        await fixture.whenStable();
        const nativeEl = fixture.nativeElement as HTMLElement;
        expect(nativeEl.querySelector('[data-testid="error-screen"]')).toBeNull();
    });

    it("renders the error screen when there is an error", async () => {
        const errorService = TestBed.inject(ErrorService);
        errorService.notFound();
        await fixture.whenStable();
        const nativeEl = fixture.nativeElement as HTMLElement;
        expect(nativeEl.querySelector('[data-testid="error-screen"]')).not.toBeNull();
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void }>([
        { variant: 'not-found', call: s => s.notFound() },
        { variant: 'connection-lost', call: s => s.connectionLost() },
        { variant: 'server-error', call: s => s.serverError() },
        { variant: 'game-corrupted', call: s => s.gameCorrupted() },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials() },
        { variant: 'session-replaced', call: s => s.sessionReplaced() }
    ])("sets data-variant to '$variant' when error is $variant", async ({ variant, call }) => {
        const service = TestBed.inject(ErrorService)
        call(service);
        await fixture.whenStable();
        const page = fixture.nativeElement.querySelector('[data-testid="error-screen"]');
        expect(page?.getAttribute('data-variant')).toBe(variant);
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void }>([
        { variant: 'not-found', call: s => s.notFound() },
        { variant: 'connection-lost', call: s => s.connectionLost() },
        { variant: 'server-error', call: s => s.serverError() },
        { variant: 'game-corrupted', call: s => s.gameCorrupted() },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials() },
        { variant: 'session-replaced', call: s => s.sessionReplaced() }
    ])("gives the $variant screen a variant color so its title stays readable", async ({ call }) => {
        // Les tokens vivent dans styles.scss, absent des tests : jsdom résout var() et renvoie '' sinon.
        for (const token of VARIANT_SOURCE_TOKENS) {
            document.documentElement.style.setProperty(token, '#000');
        }
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const screen: HTMLElement = fixture.nativeElement.querySelector('[data-testid="error-screen"]');
        expect(getComputedStyle(screen).getPropertyValue('--variant-color')).not.toBe('');
    });

    it("clears the error when user asks to return on homepage once the session is ready", async () => {
        const service = TestBed.inject(ErrorService);
        service.notFound();
        await fixture.whenStable();
        const homeButton: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        homeButton.click();
        expect(service.currentError()).toBeNull();
    });

    it("keeps the error when user asks to return on homepage while the session is not ready", async () => {
        sessionReady = false;
        const service = TestBed.inject(ErrorService);
        service.connectionLost();
        await fixture.whenStable();
        const homeButton: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        homeButton.click();
        expect(service.currentError()).toEqual({ variant: 'connection-lost' });
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void, iconName: string }>([
        { variant: 'not-found', call: s => s.notFound(), iconName: "map-pin-off" },
        { variant: 'connection-lost', call: s => s.connectionLost(), iconName: "wifi-off" },
        { variant: 'server-error', call: s => s.serverError(), iconName: "server-crash" },
        { variant: 'game-corrupted', call: s => s.gameCorrupted(), iconName: "octagon-alert" },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials(), iconName: "shield-x" },
        { variant: 'session-replaced', call: s => s.sessionReplaced(), iconName: "app-window" }
    ])("renders the main icon when error is $variant", async ({ call, iconName }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const mainIcon = fixture.debugElement.query(By.css('[data-testid="main-icon"]'));
        const iconInstance: IconStub = mainIcon.componentInstance;
        expect(iconInstance.name()).toBe(iconName);
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void, content: string }>([
        { variant: 'not-found', call: s => s.notFound(), content: "Erreur 404" },
        { variant: 'connection-lost', call: s => s.connectionLost(), content: "Connexion perdue" },
        { variant: 'server-error', call: s => s.serverError(), content: "Erreur 500 · Serveur" },
        { variant: 'game-corrupted', call: s => s.gameCorrupted(), content: "Incident critique" },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials(), content: "Authentification refusée" },
        { variant: 'session-replaced', call: s => s.sessionReplaced(), content: "Session remplacée" }
    ])("renders the eyebrow when error is $variant", async ({ call, content }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const eyebrow = fixture.nativeElement.querySelector('[data-testid="eyebrow"]');
        expect(eyebrow.textContent).toContain(content);
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void, title: string }>([
        { variant: 'not-found', call: s => s.notFound(), title: "Cette page n'existe pas (encore)" },
        { variant: 'connection-lost', call: s => s.connectionLost(), title: "Le hub ne répond plus" },
        { variant: 'server-error', call: s => s.serverError(), title: "Le serveur a rencontré un problème" },
        { variant: 'game-corrupted', call: s => s.gameCorrupted(), title: "Cette partie est corrompue" },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials(), title: "Identifiants invalides" },
        { variant: 'session-replaced', call: s => s.sessionReplaced(), title: "Un autre onglet a pris la main" }
    ])("renders the title when error is $variant", async ({ call, title }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const titleField = fixture.nativeElement.querySelector('[data-testid="title"]');
        expect(titleField.textContent.replace(/\s+/g, ' ').trim()).toContain(title);
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void, message: string }>([
        { variant: 'not-found', call: s => s.notFound(), message: "Le lien que vous avez suivi est cassé ou la ressource a été supprimée. Vérifiez l'URL ou retournez à l'accueil pour repartir d'un endroit connu." },
        { variant: 'connection-lost', call: s => s.connectionLost(), message: "L'application n'arrive plus à communiquer avec le serveur Quiz Buzzer. Cela peut être un problème temporaire de réseau ou un redémarrage du hub." },
        { variant: 'server-error', call: s => s.serverError(), message: "Une erreur inattendue s'est produite côté hub. Ce n'est pas un problème lié à votre action — l'incident a été enregistré dans les logs et peut être consulté pour diagnostic." },
        { variant: 'game-corrupted', call: s => s.gameCorrupted(), message: "L'état de la partie « Soirée découverte du monde » est devenu incohérent et ne peut pas être restauré. Cela peut arriver suite à un crash du hub ou une déconnexion prolongée. Les scores enregistrés jusqu'ici sont conservés en sécurité." },
        { variant: 'invalid-credentials', call : s => s.invalidCredentials(), message: "L'application n'a pas pu se connecter au serveur Quiz Buzzer. Les identifiants ne sont pas corrects." },
        { variant: 'session-replaced', call: s => s.sessionReplaced(), message: "Votre session a été ouverte dans un autre onglet. Fermez celui-ci ou rechargez la page pour reprendre la main." }
    ])("renders the message when error is $variant", async ({ call, message }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const messageField = fixture.nativeElement.querySelector('[data-testid="message"]');
        expect(messageField.textContent).toContain(message);
    });

    it("does not promise an automatic reconnection when the connection is lost", async () => {
        const service = TestBed.inject(ErrorService);
        service.connectionLost();
        await fixture.whenStable();
        const messageField = fixture.nativeElement.querySelector('[data-testid="message"]');
        expect(messageField.textContent.toLowerCase()).not.toContain('reconnexion');
    });

    it("renders a label for Home button", async () => {
        const service = TestBed.inject(ErrorService);
        service.notFound();
        await fixture.whenStable();
        const homeButtonField = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        expect(homeButtonField.textContent).not.toBe("");
    });

    it("navigate to Home when clicking on Home button", async () => {
        const service = TestBed.inject(ErrorService);
        service.notFound();
        await fixture.whenStable();
        const homeButtonField: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        homeButtonField.click();
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
    });

    it("labels the top bar button 'Recharger la page' when the session was replaced", async () => {
        TestBed.inject(ErrorService).sessionReplaced();
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        expect(button.textContent?.trim()).toBe("Recharger la page");
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void }>([
        { variant: 'not-found', call: s => s.notFound() },
        { variant: 'connection-lost', call: s => s.connectionLost() },
        { variant: 'server-error', call: s => s.serverError() },
        { variant: 'game-corrupted', call: s => s.gameCorrupted() },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials() }
    ])("keeps the label 'Retour à l'accueil' when error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        expect(button.textContent?.trim()).toBe("Retour à l'accueil");
    });

    it("reloads the application from the root when the session was replaced and the button is clicked", async () => {
        TestBed.inject(ErrorService).sessionReplaced();
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockReloader.reloadFromRoot).toHaveBeenCalledTimes(1);
    });

    it("neither navigates nor clears the error itself when reloading after the session was replaced", async () => {
        const service = TestBed.inject(ErrorService);
        service.sessionReplaced();
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockRouter.navigate).not.toHaveBeenCalled();
        expect(service.currentError()).toEqual({ variant: 'session-replaced' });
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void }>([
        { variant: 'not-found', call: s => s.notFound() },
        { variant: 'connection-lost', call: s => s.connectionLost() },
        { variant: 'server-error', call: s => s.serverError() },
        { variant: 'game-corrupted', call: s => s.gameCorrupted() },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials() }
    ])("does not reload the page when the button is clicked and error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockReloader.reloadFromRoot).not.toHaveBeenCalled();
    });

    it("draws a refresh icon on the button when the session was replaced", async () => {
        TestBed.inject(ErrorService).sessionReplaced();
        await fixture.whenStable();
        const icon = fixture.debugElement.query(By.css('[data-testid="home-button"] app-icon'));
        expect((icon.componentInstance as IconStub).name()).toBe("refresh-cw");
    });

    it.each<{ variant: ErrorContext['variant'], call: (s: ErrorService) => void }>([
        { variant: 'not-found', call: s => s.notFound() },
        { variant: 'connection-lost', call: s => s.connectionLost() },
        { variant: 'server-error', call: s => s.serverError() },
        { variant: 'game-corrupted', call: s => s.gameCorrupted() },
        { variant: 'invalid-credentials', call: s => s.invalidCredentials() }
    ])("draws a house icon on the button when error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const icon = fixture.debugElement.query(By.css('[data-testid="home-button"] app-icon'));
        expect((icon.componentInstance as IconStub).name()).toBe("house");
    });
});

describe("Tag colors", async () => {
    it("renders at least a em tag when a colored title is required", async () => {
        const mockRouter: { navigate: Mock } = { navigate: vi.fn() };
        const context: ErrorContext = { variant: "connection-lost" };
        const mockService: { currentError: Mock } = { currentError: vi.fn().mockReturnValue(context) };
        const variantConfig: ErrorVariantConfig = {
            icon: "any-icon",
            eyebrow: "any-eyebrow",
            titleSegments: [
                { content: "Any title " },
                { content: "(for sure)", colored: true },
                { content: "!!!" }
            ],
            message: "any-message"
        };
        const mockConfigurationService: { configFor: Mock } = { configFor: vi.fn().mockReturnValue(variantConfig) };
        await TestBed.configureTestingModule({
            providers: [
                { provide: Router, useValue: mockRouter },
                { provide: ErrorService, useValue: mockService },
                { provide: VariantConfigurationService, useValue: mockConfigurationService }
            ]
        }).compileComponents();
        stubIconIn(ErrorPage);
        const fixture: ComponentFixture<ErrorPage> = TestBed.createComponent(ErrorPage);
        await fixture.whenStable();
        const titleField: HTMLElement = fixture.nativeElement.querySelector('[data-testid="title"]');
        expect(titleField.innerHTML).toContain("<em ");
    });
});