import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { THEME_NAME_DIALOG_TITLE_ID, ThemeNameDialog } from './theme-name-dialog';
import { Icon } from '../../shared/ui/icon/icon';
import { ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';

@Component({
    selector: 'app-theme-list',
    templateUrl: './theme-list.html',
    styleUrl: './theme-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon]
})
export class ThemeList {
    private readonly dialog = inject(Dialog);
    protected readonly page = signal<ThemeListData | null>(null);
    // Un échec laisse la page sans rien à montrer : ni cartes, ni « Aucun thème » (la liste est inconnue, pas vide).
    protected readonly failed = signal(false);

    constructor() {
        inject(ThemeService).list()
            .pipe(takeUntilDestroyed())
            .subscribe({
                next: page => this.page.set(page),
                error: () => this.failed.set(true)
            });
    }

    protected openNewThemeDialog(): void {
        this.dialog.open(ThemeNameDialog, { ariaLabelledBy: THEME_NAME_DIALOG_TITLE_ID });
    }
}
