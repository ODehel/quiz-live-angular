import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../icon/icon';

// Une liste qui n'a pas pu être chargée : ce qui manque, et un nouvel essai sans recharger la page (décision #359).
@Component({
    selector: 'app-load-error',
    templateUrl: './load-error.html',
    styleUrl: './load-error.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon],
    host: { class: 'error-state' }
})
export class LoadError {
    readonly message = input.required<string>();
    // Un nouvel essai est en vol.
    readonly loading = input.required<boolean>();
    readonly retry = output();

    protected onRetryClick(): void {
        if (!this.loading()) this.retry.emit();
    }
}
