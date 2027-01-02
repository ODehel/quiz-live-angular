import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ErrorPage } from "./error-page";
import { ErrorVariantConfig } from "./error-variant-config";
import { ErrorContext, ErrorService } from "./error.service";
import { ERROR_CASES, errorCasesExcept, errorCasesWith } from "./error.test-helpers";
import { stubIconIn } from "../../shared/ui/icon/icon.test-helpers";
import { By } from "@angular/platform-browser";
import { IconStub } from "../../shared/ui/icon/icon.stub";
import { Router } from "@angular/router";
import { Mock } from "vitest";
import { VariantConfigurationService } from "./variant-configuration.service";
import { AuthService } from "../authentication/auth.service";
import { PAGE_RELOADER } from "../page/page-reloader";

const VARIANT_SOURCE_TOKENS = [
    '--accent-primary',
    '--semantic-warning',
    '--semantic-danger',
    '--semantic-critical'
];

// La session est perdue : seul un rechargement la rouvre (US-ANG-001 CA-26 et CA-37).
const LOST_SESSION_VARIANTS: ErrorContext['variant'][] = ['session-replaced', 'connection-lost', 'invalid-credentials'];
const LOST_SESSION_CASES = ERROR_CASES.filter(({ variant }) => LOST_SESSION_VARIANTS.includes(variant));
const OTHER_CASES = errorCasesExcept(...LOST_SESSION_VARIANTS);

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

    it.each(ERROR_CASES)("sets data-variant to '$variant' when error is $variant", async ({ variant, call }) => {
        const service = TestBed.inject(ErrorService)
        call(service);
        await fixture.whenStable();
        const page = fixture.nativeElement.querySelector('[data-testid="error-screen"]');
        expect(page?.getAttribute('data-variant')).toBe(variant);
    });

    it.each(ERROR_CASES)("gives the $variant screen a variant color so its title stays readable", async ({ call }) => {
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
        service.notFound();
        await fixture.whenStable();
        const homeButton: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        homeButton.click();
        expect(service.currentError()).toEqual({ variant: 'not-found' });
    });

    it.each(errorCasesWith<{ iconName: string }>({
        'not-found': { iconName: "map-pin-off" },
        'connection-lost': { iconName: "wifi-off" },
        'server-error': { iconName: "server-crash" },
        'game-corrupted': { iconName: "octagon-alert" },
        'invalid-credentials': { iconName: "shield-x" },
        'session-replaced': { iconName: "app-window" }
    }))("renders the main icon when error is $variant", async ({ call, iconName }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const mainIcon = fixture.debugElement.query(By.css('[data-testid="main-icon"]'));
        const iconInstance: IconStub = mainIcon.componentInstance;
        expect(iconInstance.name()).toBe(iconName);
    });

    it.each(errorCasesWith<{ content: string }>({
        'not-found': { content: "Erreur 404" },
        'connection-lost': { content: "Connexion perdue" },
        'server-error': { content: "Erreur 500 · Serveur" },
        'game-corrupted': { content: "Incident critique" },
        'invalid-credentials': { content: "Authentification refusée" },
        'session-replaced': { content: "Session remplacée" }
    }))("renders the eyebrow when error is $variant", async ({ call, content }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const eyebrow = fixture.nativeElement.querySelector('[data-testid="eyebrow"]');
        expect(eyebrow.textContent).toContain(content);
    });

    it.each(errorCasesWith<{ title: string }>({
        'not-found': { title: "Cette page n'existe pas (encore)" },
        'connection-lost': { title: "Le hub ne répond plus" },
        'server-error': { title: "Le serveur a rencontré un problème" },
        'game-corrupted': { title: "Cette partie est corrompue" },
        'invalid-credentials': { title: "Identifiants invalides" },
        'session-replaced': { title: "Un autre onglet a pris la main" }
    }))("renders the title when error is $variant", async ({ call, title }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const titleField = fixture.nativeElement.querySelector('[data-testid="title"]');
        expect(titleField.textContent.replace(/\s+/g, ' ').trim()).toContain(title);
    });

    it.each(errorCasesWith<{ message: string }>({
        'not-found': { message: "Le lien que vous avez suivi est cassé ou la ressource a été supprimée. Vérifiez l'URL ou retournez à l'accueil pour repartir d'un endroit connu." },
        'connection-lost': { message: "L'application n'arrive plus à communiquer avec le serveur Quiz Buzzer. Cela peut être un problème temporaire de réseau ou un redémarrage du hub." },
        'server-error': { message: "Une erreur inattendue s'est produite côté hub. Ce n'est pas un problème lié à votre action — l'incident a été enregistré dans les logs et peut être consulté pour diagnostic." },
        'game-corrupted': { message: "L'état de la partie « Soirée découverte du monde » est devenu incohérent et ne peut pas être restauré. Cela peut arriver suite à un crash du hub ou une déconnexion prolongée. Les scores enregistrés jusqu'ici sont conservés en sécurité." },
        'invalid-credentials': { message: "L'application n'a pas pu se connecter au serveur Quiz Buzzer. Les identifiants ne sont pas corrects." },
        'session-replaced': { message: "Votre session a été ouverte dans un autre onglet. Fermez celui-ci ou rechargez la page pour reprendre la main." }
    }))("renders the message when error is $variant", async ({ call, message }) => {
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

    it.each(LOST_SESSION_CASES)("labels the top bar button 'Recharger la page' when error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        expect(button.textContent?.trim()).toBe("Recharger la page");
    });

    it.each(OTHER_CASES)("keeps the label 'Retour à l'accueil' when error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        expect(button.textContent?.trim()).toBe("Retour à l'accueil");
    });

    it.each(LOST_SESSION_CASES)("reloads the application from the root when the button is clicked and error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockReloader.reloadFromRoot).toHaveBeenCalledTimes(1);
    });

    it.each(LOST_SESSION_CASES)("neither navigates nor clears the error itself when reloading and error is $variant", async ({ variant, call }) => {
        const service = TestBed.inject(ErrorService);
        call(service);
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockRouter.navigate).not.toHaveBeenCalled();
        expect(service.currentError()).toEqual({ variant });
    });

    it.each(OTHER_CASES)("does not reload the page when the button is clicked and error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="home-button"]');
        button.click();
        expect(mockReloader.reloadFromRoot).not.toHaveBeenCalled();
    });

    it.each(LOST_SESSION_CASES)("draws a refresh icon on the button when error is $variant", async ({ call }) => {
        call(TestBed.inject(ErrorService));
        await fixture.whenStable();
        const icon = fixture.debugElement.query(By.css('[data-testid="home-button"] app-icon'));
        expect((icon.componentInstance as IconStub).name()).toBe("refresh-cw");
    });

    it.each(OTHER_CASES)("draws a house icon on the button when error is $variant", async ({ call }) => {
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