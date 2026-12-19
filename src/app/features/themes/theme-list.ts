import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, Observable } from 'rxjs';
import { THEME_NAME_DIALOG_TITLE_ID, ThemeNameDialog } from './theme-name-dialog';
import { Icon } from '../../shared/ui/icon/icon';
import { Theme, ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';

@Component({
    selector: 'app-theme-list',
    templateUrl: './theme-list.html',
    styleUrl: './theme-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon]
})
export class ThemeList {
    private readonly dialog = inject(Dialog);
    private readonly themes = inject(ThemeService);
    private readonly toast = inject(ToastService);
    private readonly destroyRef = inject(DestroyRef);
    protected readonly page = signal<ThemeListData | null>(null);
    // Un échec laisse la page sans rien à montrer : ni cartes, ni « Aucun thème » (la liste est inconnue, pas vide).
    protected readonly failed = signal(false);

    constructor() {
        this.load();
    }

    private load(): void {
        this.themes.list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: page => {
                    this.page.set(page);
                    this.failed.set(false);
                },
                error: () => this.failed.set(true)
            });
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

    // Le même `ThemeNameDialog` sert la création et le renommage ; le nom de la modale suit son titre (CA-20).
    private openNameDialog(theme: Theme | undefined): Observable<Theme> {
        return this.dialog
            .open<Theme>(ThemeNameDialog, { ariaLabelledBy: THEME_NAME_DIALOG_TITLE_ID, data: theme })
            .closed.pipe(filter((result): result is Theme => result !== undefined));
    }
}
