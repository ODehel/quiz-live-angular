import { DIALOG_DATA } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { hubCodeOf } from "../../core/hub/hub-code";
import { Theme, ThemeService } from "../../core/themes/theme.service";
import { cleanedName, NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "../../shared/domain/quiz-name/quiz-name";
import { Icon } from "../../shared/ui/icon/icon";
import { NameDialog, refusalMessage } from "../../shared/ui/name-dialog/name-dialog";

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
const FIELD = { label: 'Nom du thème', hint: `${NAME_MIN_LENGTH} à ${NAME_MAX_LENGTH} caractères, commence par une majuscule.` };
const WORDING = {
    create: { ...FIELD, title: 'Nouveau thème', submit: 'Créer le thème', failure: 'Erreur lors de la création' },
    rename: { ...FIELD, title: 'Renommer le thème', submit: 'Enregistrer', failure: 'Erreur lors du renommage' },
};

// Le message inline de chaque refus du hub (CA-8 ; « Nom invalide » : point de vigilance de la spec).
const HUB_MESSAGES: Record<string, string> = {
    VALIDATION_ERROR: 'Nom invalide',
    THEME_ALREADY_EXISTS: 'Un thème porte déjà ce nom',
};

@Component({
    templateUrl: '../../shared/ui/name-dialog/name-dialog.html',
    styleUrl: '../../shared/ui/name-dialog/name-dialog.scss',
    imports: [Icon],
    // Gabarit et feuille partagés : sans cet attribut, Angular donne le même identifiant aux deux modales (NG0912).
    host: { 'data-name-dialog': 'theme' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ThemeNameDialog extends NameDialog<Theme> {
    protected readonly titleId = THEME_NAME_DIALOG_TITLE_ID;
    // Le thème à renommer ; absent à la création.
    private readonly theme = inject<Theme | null | undefined>(DIALOG_DATA, { optional: true }) ?? null;
    protected readonly wording = this.theme === null ? WORDING.create : WORDING.rename;
    private readonly themes = inject(ThemeService);
    protected readonly name = signal(this.theme?.name ?? '');

    // Le nom part nettoyé comme le hub le stockera (CA-7).
    protected clean(name: string): string {
        return cleanedName(name);
    }

    protected refusal(cleaned: string): string | null {
        return nameRefusal(cleaned);
    }

    // CA-13 : casse ignorée.
    protected isUnchanged(cleaned: string): boolean {
        return this.theme?.name.toLowerCase() === cleaned.toLowerCase();
    }

    protected send(name: string): Promise<Theme> {
        return this.theme === null ? this.themes.create(name) : this.themes.rename(this.theme.id, name);
    }

    protected failureMessage(error: unknown): string {
        return refusalMessage(hubCodeOf(error), HUB_MESSAGES, this.wording.failure);
    }
}
