import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { hubCodeOf } from "../../core/hub/hub-code";
import { Theme, ThemeService } from "../../core/themes/theme.service";
import { cleanedName, NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "../../shared/domain/quiz-name/quiz-name";
import { Icon } from "../../shared/ui/icon/icon";

export const THEME_NAME_DIALOG_TITLE_ID = 'theme-name-dialog-title';

// Le régime allégé de US-ANG-009 (« Validation locale ») : non vide, majuscule initiale, 3 à 40 caractères ; le reste est jugé par le hub.
const NAME_REFUSALS = {
    EMPTY: 'Le nom est obligatoire',
    NO_CAPITAL: 'Le nom doit commencer par une majuscule',
    BAD_LENGTH: `Le nom doit faire entre ${NAME_MIN_LENGTH} et ${NAME_MAX_LENGTH} caractères`,
};

function nameRefusal(cleaned: string): string | null {
    if (cleaned === '') return NAME_REFUSALS.EMPTY;
    if (!/^\p{Lu}/u.test(cleaned)) return NAME_REFUSALS.NO_CAPITAL;
    return cleaned.length < NAME_MIN_LENGTH || cleaned.length > NAME_MAX_LENGTH ? NAME_REFUSALS.BAD_LENGTH : null;
}

// Les textes de la modale selon son mode : la création (aucune donnée) ou le renommage (le thème à renommer, CA-11).
const WORDING = {
    create: { title: 'Nouveau thème', submit: 'Créer le thème', failure: 'Erreur lors de la création' },
    rename: { title: 'Renommer le thème', submit: 'Enregistrer', failure: 'Erreur lors du renommage' },
};

// Le message inline de chaque refus du hub (CA-8 ; « Nom invalide » : point de vigilance de la spec).
const HUB_MESSAGES: Record<string, string> = {
    VALIDATION_ERROR: 'Nom invalide',
    THEME_ALREADY_EXISTS: 'Un thème porte déjà ce nom',
};

// Tout autre échec (500, réseau, 404, code inconnu) dit le `failure` du mode : constat reporté d'office.
function messageOf(code: unknown, failure: string): string {
    return typeof code === 'string' && Object.hasOwn(HUB_MESSAGES, code) ? HUB_MESSAGES[code] : failure;
}

@Component({
    templateUrl: './theme-name-dialog.html',
    styleUrl: './theme-name-dialog.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ThemeNameDialog {
    protected readonly titleId = THEME_NAME_DIALOG_TITLE_ID;
    // Le thème à renommer ; absent à la création.
    private readonly theme = inject<Theme | null | undefined>(DIALOG_DATA, { optional: true }) ?? null;
    protected readonly wording = this.theme === null ? WORDING.create : WORDING.rename;
    private readonly themes = inject(ThemeService);
    // Fermé avec le thème créé ; sans résultat quand le maître renonce.
    private readonly dialogRef: DialogRef<Theme> = inject(DialogRef);
    protected readonly name = signal(this.theme?.name ?? '');
    protected readonly error = signal<string | null>(null);
    private sending = false;

    protected cancel(): void { this.dialogRef.close(); }

    protected onNameInput(event: Event): void {
        this.name.set((event.target as HTMLInputElement).value);
    }

    private send(name: string): Promise<Theme> {
        return this.theme === null ? this.themes.create(name) : this.themes.rename(this.theme.id, name);
    }

    // Le nom part nettoyé comme le hub le stockera (CA-7) ; la modale reste ouverte tant que le hub refuse (CA-8).
    protected async onSubmit(event: Event): Promise<void> {
        event.preventDefault();
        if (this.sending) return;
        const name = cleanedName(this.name());
        const refusal = nameRefusal(name);
        if (refusal !== null) {
            this.error.set(refusal);
            return;
        }
        // CA-13 : le nom nettoyé, valide, ne change rien (casse ignorée) : pas d'appel, la modale se ferme sans résultat.
        if (this.theme?.name.toLowerCase() === name.toLowerCase()) {
            this.dialogRef.close();
            return;
        }
        this.sending = true;
        try {
            this.dialogRef.close(await this.send(name));
        } catch (error) {
            this.error.set(messageOf(hubCodeOf(error), this.wording.failure));
        } finally {
            this.sending = false;
        }
    }
}
