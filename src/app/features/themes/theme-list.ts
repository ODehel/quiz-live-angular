import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, filter, map, Observable, of, Subject, switchMap } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { THEME_NAME_DIALOG_TITLE_ID, ThemeNameDialog } from './theme-name-dialog';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { Icon } from '../../shared/ui/icon/icon';
import { Theme, ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';

const THEME_HAS_QUESTIONS_CODE = 'THEME_HAS_QUESTIONS';
const THEME_HAS_QUESTIONS_MESSAGE = 'Ce thème contient des questions — supprimez ou réaffectez-les d\'abord';
// Constat reporté d'office : le CDC ne dit que le refus `409` ; tout autre échec garde ce message générique.
const DELETE_FAILED = 'Erreur lors de la suppression';

@Component({
    selector: 'app-theme-list',
    templateUrl: './theme-list.html',
    styleUrl: './theme-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon, LoadError]
})
export class ThemeList {
    private readonly dialog = inject(Dialog);
    private readonly themes = inject(ThemeService);
    private readonly toast = inject(ToastService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly destroyRef = inject(DestroyRef);
    protected readonly page = signal<ThemeListData | null>(null);
    // Un échec laisse la page sans rien à montrer : ni cartes, ni « Aucun thème » (la liste est inconnue, pas vide).
    protected readonly failed = signal(false);
    protected readonly loading = signal(false);

    // Chaque lecture annule la précédente encore en cours : la dernière demandée gagne, pas la dernière reçue.
    private readonly reads = new Subject<void>();

    constructor() {
        this.reads
            .pipe(
                switchMap(() => this.themes.list().pipe(
                    map(page => ({ page })),
                    catchError(() => of(null))
                )),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe(read => {
                this.loading.set(false);
                this.failed.set(read === null);
                if (read) this.page.set(read.page);
            });
        this.load();
    }

    protected load(): void {
        this.loading.set(true);
        this.reads.next();
    }

    // La modale se ferme avec le thème créé (`201`) : la liste est relue, avec un toast (CA-7) ; sans résultat, rien.
    protected openNewThemeDialog(): void {
        this.openNameDialog(undefined).subscribe(() => {
            this.toast.add({ message: 'Thème créé', type: 'success', duration: TOAST_DURATION });
            this.load();
        });
    }

    // Même modale, ouverte sur le thème de la carte (CA-11). Elle se ferme avec le thème mis à jour (`200`) : sa carte est remplacée
    // sur place, sans relire la liste, le total ne change pas (CA-14). Nom inchangé ou renoncement : sans résultat, rien.
    protected openRenameDialog(theme: Theme): void {
        this.openNameDialog(theme).subscribe(renamed => {
            this.page.update(page => page && { ...page, themes: page.themes.map(t => (t.id === renamed.id ? renamed : t)) });
            this.toast.add({ message: 'Thème renommé', type: 'success', duration: TOAST_DURATION });
        });
    }

    // Confirmation avant tout appel (CA-17). Sur `204`, la carte est retirée sur place et le total baissé, sans relire la liste (CA-18) ;
    // sur un refus, la carte reste et un toast dit pourquoi (CA-19).
    protected async onDeleteClick({ id, name }: Theme): Promise<void> {
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer le thème ?',
            message: `Le thème « ${name} » sera supprimé.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.themes.delete(id);
        } catch (error) {
            this.toast.error(hubCodeOf(error) === THEME_HAS_QUESTIONS_CODE ? THEME_HAS_QUESTIONS_MESSAGE : DELETE_FAILED);
            return;
        }
        this.page.update(page => page && { themes: page.themes.filter(t => t.id !== id), total: page.total - 1 });
        this.toast.add({ message: 'Thème supprimé', type: 'success', duration: TOAST_DURATION });
    }

    // Le même `ThemeNameDialog` sert la création et le renommage ; le nom de la modale suit son titre (CA-20).
    private openNameDialog(theme: Theme | undefined): Observable<Theme> {
        return this.dialog
            .open<Theme>(ThemeNameDialog, { ariaLabelledBy: THEME_NAME_DIALOG_TITLE_ID, data: theme })
            .closed.pipe(filter((result): result is Theme => result !== undefined));
    }
}
