import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { HttpErrorResponse } from "@angular/common/http";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Mock } from "vitest";
import { Theme, ThemeService } from "../../core/themes/theme.service";
import { stubIconIn } from "../../shared/ui/icon/icon.test-helpers";
import { ThemeNameDialog } from "./theme-name-dialog";

describe("Theme Name Dialog", () => {
    describe("Title", () => {
        it("renders the title 'Nouveau thème'", async () => {
            const { element } = await createThemeNameDialog();

            expect(element.querySelector('[data-testid="title"]')?.textContent?.trim()).toBe("Nouveau thème");
        });
    });

    describe("Name field", () => {
        it("renders the field labelled 'Nom du thème'", async () => {
            const { element } = await createThemeNameDialog();

            const input = element.querySelector<HTMLInputElement>('[data-testid="name-field"]');
            expect(input?.labels?.[0]?.textContent?.trim()).toBe("Nom du thème");
        });

        it("renders a single text input and nothing else to fill in", async () => {
            const { element } = await createThemeNameDialog();

            const fields = Array.from(element.querySelectorAll('input, textarea, select'));
            expect(fields.map(field => field.getAttribute('type'))).toEqual(['text']);
        });
    });

    describe("Hint", () => {
        it("shows the rule of the mockup under the field", async () => {
            const { element } = await createThemeNameDialog();

            expect(textOf(element, "name-hint")).toBe("3 à 40 caractères, commence par une majuscule.");
        });

        it("keeps the placeholder of the mockup out of the field", async () => {
            const { element } = await createThemeNameDialog();

            expect(element.querySelector('[data-testid="name-field"]')?.hasAttribute("placeholder")).toBe(false);
        });

        it("describes the field by the hint alone while nothing is refused", async () => {
            const { element } = await createThemeNameDialog();

            const hint = element.querySelector('[data-testid="name-hint"]');
            expect(hint?.id).not.toBe("");
            expect(element.querySelector('[data-testid="name-field"]')?.getAttribute("aria-describedby")).toBe(hint?.id);
        });

        it("describes the field by the hint and then the message once a refusal shows", async () => {
            const { fixture, element } = await createThemeNameDialog();
            type(element, "ab");

            await submit(fixture);

            const ids = [element.querySelector('[data-testid="name-hint"]')?.id, element.querySelector('[data-testid="name-error"]')?.id];
            expect(ids.every(id => id !== undefined && id !== "")).toBe(true);
            expect(element.querySelector('[data-testid="name-field"]')?.getAttribute("aria-describedby")).toBe(ids.join(" "));
        });

        it("sets the hint at 12px, 6px under the field, as the mockup does", async () => {
            const { element } = await createThemeNameDialog();

            const style = getComputedStyle(element.querySelector('[data-testid="name-hint"]') as HTMLElement);
            // La couleur (`--text-muted`) est une variable : jsdom ne la résout pas, elle est lue en navigateur (PR).
            expect([style.fontSize, style.marginTop]).toEqual(["12px", "6px"]);
        });
    });

    describe("Closing", () => {
        it.each(["cancel", "close"])("closes the dialog without a result from the '%s' button", async (testId) => {
            const { element, fakeDialogRef } = await createThemeNameDialog();

            element.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();

            expect(fakeDialogRef.close).toHaveBeenCalledExactlyOnceWith();
        });

        it("labels the cancel button 'Annuler'", async () => {
            const { element } = await createThemeNameDialog();

            expect(element.querySelector('[data-testid="cancel"]')?.textContent?.trim()).toBe("Annuler");
        });

        it("offers the buttons 'Annuler' and 'Créer le thème' next to the close cross", async () => {
            const { element } = await createThemeNameDialog();

            const labels = Array.from(element.querySelectorAll('button')).map(button => button.textContent?.trim());
            expect(labels).toEqual(["", "Annuler", "Créer le thème"]);
        });
    });

    describe("Submit button (US-ANG-009 CA-6, CA-10)", () => {
        it("is the primary button of the dialog, enabled whatever the field holds", async () => {
            const { element } = await createThemeNameDialog();

            const button = element.querySelector<HTMLButtonElement>('[data-testid="submit"]');
            expect(button?.classList.contains("btn-primary")).toBe(true);
            expect(button?.disabled).toBe(false);
        });

        it("submits the form the name field belongs to, as Enter does in the field", async () => {
            const { element } = await createThemeNameDialog();

            const form = element.querySelector("form");
            expect(form?.contains(element.querySelector('[data-testid="name-field"]'))).toBe(true);
            expect(element.querySelector<HTMLButtonElement>('[data-testid="submit"]')?.type).toBe("submit");
            expect(element.querySelector('[data-testid="cancel"]')?.getAttribute("type")).toBe("button");
            expect(element.querySelector('[data-testid="close"]')?.getAttribute("type")).toBe("button");
        });

        it("sends from the submit event of the form, without leaving the page", async () => {
            const { fixture, element, create } = await createThemeNameDialog();
            type(element, "Gastronomie");

            const event = new Event("submit", { cancelable: true });
            element.querySelector("form")?.dispatchEvent(event);
            await fixture.whenStable();

            expect(create).toHaveBeenCalledExactlyOnceWith("Gastronomie");
            expect(event.defaultPrevented).toBe(true);
        });
    });

    describe("Local validation (US-ANG-009 CA-6)", () => {
        it.each([
            ["is empty", "", "Le nom est obligatoire"],
            ["is only blanks", "   ", "Le nom est obligatoire"],
            ["starts with a lowercase letter", "gastronomie", "Le nom doit commencer par une majuscule"],
            ["starts with an accented lowercase letter", "élan", "Le nom doit commencer par une majuscule"],
            ["starts with a digit", "1abc", "Le nom doit commencer par une majuscule"],
            ["has 2 characters", "Ab", "Le nom doit faire entre 3 et 40 caractères"],
            ["has 2 characters once cleaned of its blanks", "  Ab        ", "Le nom doit faire entre 3 et 40 caractères"],
            ["has 41 characters", "A" + "b".repeat(40), "Le nom doit faire entre 3 et 40 caractères"],
        ])("says so inline and sends nothing when the name %s", async (_label, name, message) => {
            const { fixture, element, create, fakeDialogRef } = await createThemeNameDialog();
            type(element, name);

            await submit(fixture);

            expect(textOf(element, "name-error")).toBe(message);
            expect(create).not.toHaveBeenCalled();
            expect(fakeDialogRef.close).not.toHaveBeenCalled();
        });

        it("says nothing before the form is submitted", async () => {
            const { fixture, element } = await createThemeNameDialog();
            type(element, "a");
            await fixture.whenStable();

            expect(textOf(element, "name-error")).toBeUndefined();
        });

        it.each([
            ["3 characters", "Abc", "Abc"],
            ["an accented capital first", "Élan", "Élan"],
            ["40 characters", "A" + "b".repeat(39), "A" + "b".repeat(39)],
            ["blanks around and inside, 3 characters once cleaned", "  A     b ", "A b"],
        ])("sends the cleaned name when it has %s", async (_label, typed, sent) => {
            const { fixture, element, create } = await createThemeNameDialog();
            type(element, typed);

            await submit(fixture);

            expect(create).toHaveBeenCalledExactlyOnceWith(sent);
        });
    });

    describe("Creating (US-ANG-009 CA-7)", () => {
        it("closes the dialog with the theme the hub created", async () => {
            const { fixture, element, fakeDialogRef } = await createThemeNameDialog();
            type(element, "Gastronomie");

            await submit(fixture);

            expect(fakeDialogRef.close).toHaveBeenCalledExactlyOnceWith(created);
        });

        it("sends once while the hub has not answered, however often the form is submitted", async () => {
            const pending = new Promise<Theme>(() => undefined);
            const { fixture, element, create } = await createThemeNameDialog(() => pending);
            type(element, "Gastronomie");

            await submit(fixture);
            await submit(fixture);

            expect(create).toHaveBeenCalledOnce();
        });

        it("can be sent again once the hub has refused it", async () => {
            const { fixture, element, create } = await createThemeNameDialog(() => Promise.reject(refusal(500)));
            type(element, "Gastronomie");

            await submit(fixture);
            await submit(fixture);

            expect(create).toHaveBeenCalledTimes(2);
        });
    });

    describe("Refusal of the hub (US-ANG-009 CA-8)", () => {
        it.each([
            ["a 409 THEME_ALREADY_EXISTS", refusal(409, "THEME_ALREADY_EXISTS"), "Un thème porte déjà ce nom"],
            ["a 400 VALIDATION_ERROR", refusal(400, "VALIDATION_ERROR"), "Nom invalide"],
            ["a 500", refusal(500, "INTERNAL_ERROR"), "Erreur lors de la création"],
            ["an unknown code", refusal(409, "SOMETHING_ELSE"), "Erreur lors de la création"],
            ["a prototype property name as code", refusal(409, "toString"), "Erreur lors de la création"],
            ["a refusal without a body", refusal(502), "Erreur lors de la création"],
            ["a network failure", refusal(0), "Erreur lors de la création"],
            ["an error that is not an HTTP response", new Error("boom"), "Erreur lors de la création"],
        ])("says so inline and keeps the dialog open on %s", async (_label, failure, message) => {
            const { fixture, element, fakeDialogRef } = await createThemeNameDialog(() => Promise.reject(failure));
            type(element, "Gastronomie");

            await submit(fixture);

            expect(textOf(element, "name-error")).toBe(message);
            expect(fakeDialogRef.close).not.toHaveBeenCalled();
        });
    });

    describe("Renaming - the dialog opened on a theme (US-ANG-009 CA-11)", () => {
        it("is titled 'Renommer le thème'", async () => {
            const { element } = await createRenameDialog();

            expect(textOf(element, "title")).toBe("Renommer le thème");
        });

        it("offers 'Enregistrer' in place of 'Créer le thème'", async () => {
            const { element } = await createRenameDialog();

            const labels = Array.from(element.querySelectorAll('button')).map(button => button.textContent?.trim());
            expect(labels).toEqual(["", "Annuler", "Enregistrer"]);
            expect(element.querySelector('[data-testid="submit"]')?.classList.contains("btn-primary")).toBe(true);
        });

        it("fills the field with the original name of the theme", async () => {
            const { element } = await createRenameDialog();

            expect(element.querySelector<HTMLInputElement>('[data-testid="name-field"]')?.value).toBe("Géographie");
        });
    });

    describe("Renaming - sending (US-ANG-009 CA-14)", () => {
        it("renames the theme by its id with the cleaned name, and closes with the theme the hub updated", async () => {
            const { fixture, element, rename, fakeDialogRef } = await createRenameDialog();
            type(element, "  Géographie   du monde ");

            await submit(fixture);

            expect(rename).toHaveBeenCalledExactlyOnceWith("theme-1", "Géographie du monde");
            expect(fakeDialogRef.close).toHaveBeenCalledExactlyOnceWith(renamed);
        });

        it("sends once while the hub has not answered, however often the form is submitted", async () => {
            const pending = new Promise<Theme>(() => undefined);
            const { fixture, element, rename } = await createRenameDialog(() => pending);
            type(element, "Géographie du monde");

            await submit(fixture);
            await submit(fixture);

            expect(rename).toHaveBeenCalledOnce();
        });
    });

    describe("Renaming - unchanged name (US-ANG-009 CA-13)", () => {
        it.each([
            ["the original name as it is", "Géographie"],
            ["the original name in other cases", "GÉOGRAPHIE"],
            ["the original name with blanks around", "  Géographie "],
            ["the original name with another letter in capital", "GéoGraphie"],
        ])("closes without a result and sends nothing when the name is %s", async (_label, typed) => {
            const { fixture, element, rename, fakeDialogRef } = await createRenameDialog();
            type(element, typed);

            await submit(fixture);

            expect(rename).not.toHaveBeenCalled();
            expect(fakeDialogRef.close).toHaveBeenCalledExactlyOnceWith();
        });

        it("sends the name as soon as one letter differs from the original", async () => {
            const { fixture, element, rename } = await createRenameDialog();
            type(element, "Géographies");

            await submit(fixture);

            expect(rename).toHaveBeenCalledExactlyOnceWith("theme-1", "Géographies");
        });
    });

    describe("Renaming - refusal of the hub (US-ANG-009 CA-15)", () => {
        it.each([
            ["a 409 THEME_ALREADY_EXISTS", refusal(409, "THEME_ALREADY_EXISTS"), "Un thème porte déjà ce nom"],
            ["a 400 VALIDATION_ERROR", refusal(400, "VALIDATION_ERROR"), "Nom invalide"],
            ["a 404 THEME_NOT_FOUND", refusal(404, "THEME_NOT_FOUND"), "Erreur lors du renommage"],
            ["a 500", refusal(500, "INTERNAL_ERROR"), "Erreur lors du renommage"],
            ["an unknown code", refusal(409, "SOMETHING_ELSE"), "Erreur lors du renommage"],
            ["a prototype property name as code", refusal(409, "toString"), "Erreur lors du renommage"],
            ["a refusal without a body", refusal(502), "Erreur lors du renommage"],
            ["a network failure", refusal(0), "Erreur lors du renommage"],
            ["an error that is not an HTTP response", new Error("boom"), "Erreur lors du renommage"],
        ])("says so inline and keeps the dialog open on %s", async (_label, failure, message) => {
            const { fixture, element, fakeDialogRef } = await createRenameDialog(() => Promise.reject(failure));
            type(element, "Géographie du monde");

            await submit(fixture);

            expect(textOf(element, "name-error")).toBe(message);
            expect(fakeDialogRef.close).not.toHaveBeenCalled();
        });

        it("can be sent again once the hub has refused it", async () => {
            const { fixture, element, rename } = await createRenameDialog(() => Promise.reject(refusal(409, "THEME_ALREADY_EXISTS")));
            type(element, "Géographie du monde");

            await submit(fixture);
            await submit(fixture);

            expect(rename).toHaveBeenCalledTimes(2);
        });
    });

    describe("Renaming - local validation (US-ANG-009 CA-12)", () => {
        it.each([
            ["is emptied", "", "Le nom est obligatoire"],
            ["is only blanks", "   ", "Le nom est obligatoire"],
            ["starts with a lowercase letter", "géographie du monde", "Le nom doit commencer par une majuscule"],
            ["starts with a digit", "1abc", "Le nom doit commencer par une majuscule"],
            ["has 2 characters", "Gé", "Le nom doit faire entre 3 et 40 caractères"],
            ["has 41 characters", "G" + "é".repeat(40), "Le nom doit faire entre 3 et 40 caractères"],
        ])("says so inline and sends nothing when the name %s", async (_label, name, message) => {
            const { fixture, element, rename, fakeDialogRef } = await createRenameDialog();
            type(element, name);

            await submit(fixture);

            expect(textOf(element, "name-error")).toBe(message);
            expect(rename).not.toHaveBeenCalled();
            expect(fakeDialogRef.close).not.toHaveBeenCalled();
        });

        it("judges the name before comparing it with the original: an original that is itself refused is refused again", async () => {
            const lowercase: Theme = { ...original, name: "histoire" };
            const { fixture, rename, element, fakeDialogRef } = await createRenameDialog(undefined, lowercase);

            await submit(fixture);

            expect(textOf(element, "name-error")).toBe("Le nom doit commencer par une majuscule");
            expect(rename).not.toHaveBeenCalled();
            expect(fakeDialogRef.close).not.toHaveBeenCalled();
        });

        it("accepts the bounds: 3 and 40 characters", async () => {
            const { fixture, element, rename } = await createRenameDialog();
            type(element, "Gée");
            await submit(fixture);
            type(element, "G" + "é".repeat(39));
            await submit(fixture);

            expect(rename).toHaveBeenNthCalledWith(1, "theme-1", "Gée");
            expect(rename).toHaveBeenNthCalledWith(2, "theme-1", "G" + "é".repeat(39));
        });
    });

    describe("Layout", () => {
        it("sets the check icon of the submit button beside its label, 8px apart", async () => {
            const { element } = await createThemeNameDialog();

            const style = getComputedStyle(element.querySelector('[data-testid="submit"]') as HTMLElement);
            // jsdom computes `inline-flex` as `flex` : the test reads the flex container, the centring and the gap.
            expect([style.display, style.alignItems, style.columnGap]).toEqual(["flex", "center", "8px"]);
        });

        it("lets the header, the body and the footer sit in the frame, the form taking no box of its own", async () => {
            const { element } = await createThemeNameDialog();

            expect(getComputedStyle(element.querySelector("form") as HTMLFormElement).display).toBe("contents");
        });

        // jsdom ne calcule aucune largeur : la règle est lue dans le style du composant ; le pixel est mesuré en navigateur (PR).
        // Le panneau de CDK se cale sur son contenu : un `width: 100%` y vaut la largeur du contenu, la modale veut les 540px de la maquette.
        it("asks for the 540px of the mockup frame, narrowed to the viewport minus a 16px margin each side", async () => {
            const { element } = await createThemeNameDialog();

            const style = getComputedStyle(element);
            expect([style.width, style.maxWidth]).toEqual(["540px", `${window.innerWidth - 32}px`]);
        });

        it.each([
            ["the dialog frame", ":scope"],
            ["the name field", '[data-testid="name-field"]']
        ])("counts the padding and border of %s in its width", async (_label, selector) => {
            const { element } = await createThemeNameDialog();

            const target = selector === ":scope" ? element : element.querySelector<HTMLElement>(selector);
            expect(getComputedStyle(target as HTMLElement).boxSizing).toBe("border-box");
        });
    });

    const created: Theme = { id: "theme-9", name: "Gastronomie", createdAt: "2026-12-18T09:00:00.000Z", lastUpdatedAt: null };
    const original: Theme = { id: "theme-1", name: "Géographie", createdAt: "2026-10-14T09:00:00.000Z", lastUpdatedAt: null };
    const renamed: Theme = { ...original, name: "Géographie du monde", lastUpdatedAt: "2026-12-18T10:00:00.000Z" };

    function refusal(status: number, code?: string): HttpErrorResponse {
        return new HttpErrorResponse({ status, error: code === undefined ? null : { status, error: code, message: "…" } });
    }

    function type(element: HTMLElement, value: string): void {
        const input = element.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event("input"));
    }

    async function submit(fixture: ComponentFixture<ThemeNameDialog>): Promise<void> {
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="submit"]')?.click();
        await fixture.whenStable();
    }

    const textOf = (element: HTMLElement, testId: string) =>
        element.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

    async function createThemeNameDialog(answer: () => Promise<Theme> = () => Promise.resolve(created)) {
        const create = vi.fn(answer);
        return { ...(await mount({ create }, null)), create };
    }

    async function createRenameDialog(answer: () => Promise<Theme> = () => Promise.resolve(renamed), theme: Theme = original) {
        const rename = vi.fn(answer);
        return { ...(await mount({ rename }, theme)), rename };
    }

    async function mount(service: Partial<Record<"create" | "rename", Mock>>, data: Theme | null) {
        const fakeDialogRef: { close: Mock } = { close: vi.fn() };
        await TestBed.configureTestingModule({
            providers: [
                { provide: DialogRef, useValue: fakeDialogRef },
                { provide: DIALOG_DATA, useValue: data },
                { provide: ThemeService, useValue: service }
            ]
        }).compileComponents();
        stubIconIn(ThemeNameDialog);
        const fixture = TestBed.createComponent(ThemeNameDialog);
        await fixture.whenStable();
        return { fixture, element: fixture.nativeElement as HTMLElement, fakeDialogRef };
    }
});
