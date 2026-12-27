import { DialogRef } from '@angular/cdk/dialog';
import { computed, inject, signal, WritableSignal } from '@angular/core';

// Les textes d'une modale de nom : titre, libellé du champ, aide sous le champ s'il y en a une, bouton d'envoi.
export interface NameDialogWording {
    title: string;
    label: string;
    hint?: string;
    submit: string;
}

// Le message d'un refus du hub ; tout code absent de la table (500, réseau, 404, code inconnu) dit `failure`.
export function refusalMessage(code: unknown, messages: Record<string, string>, failure: string): string {
    return typeof code === 'string' && Object.hasOwn(messages, code) ? messages[code] : failure;
}

// Une modale qui saisit un nom et l'envoie (gabarit `name-dialog.html`, feuille `name-dialog.scss`). Chaque modale dit ses textes,
// ses règles et son envoi ; le comportement commun est ici : un seul envoi à la fois, message en ligne, fermeture sur succès.
export abstract class NameDialog<Result> {
    protected abstract readonly titleId: string;
    protected abstract readonly wording: NameDialogWording;
    protected abstract readonly name: WritableSignal<string>;
    // Fermée avec le résultat de l'envoi ; sans résultat quand le maître renonce ou ne change rien.
    private readonly dialogRef: DialogRef<Result> = inject(DialogRef);
    protected readonly error = signal<string | null>(null);
    protected readonly describedBy = computed(() => {
        const ids = [this.wording.hint === undefined ? null : 'name-hint', this.error() === null ? null : 'name-error'];
        return ids.filter(id => id !== null).join(' ') || null;
    });
    private sending = false;

    // Le nom tel qu'il sera jugé et envoyé.
    protected abstract clean(name: string): string;
    // `unchanged` est la réponse de `isUnchanged` : une modale qui ne juge pas un nom inchangé s'en sert ici.
    protected abstract refusal(cleaned: string, unchanged: boolean): string | null;
    protected abstract isUnchanged(cleaned: string): boolean;
    protected abstract send(cleaned: string): Promise<Result>;
    protected abstract failureMessage(error: unknown): string;

    protected cancel(): void { this.dialogRef.close(); }

    protected onNameInput(event: Event): void {
        this.name.set((event.target as HTMLInputElement).value);
    }

    // La modale reste ouverte tant que le nom est refusé, ici ou par le hub. Un nom inchangé que `refusal` laisse passer : aucun envoi.
    protected async onSubmit(event: Event): Promise<void> {
        event.preventDefault();
        if (this.sending) return;
        const name = this.clean(this.name());
        const unchanged = this.isUnchanged(name);
        const refusal = this.refusal(name, unchanged);
        if (refusal !== null) {
            this.error.set(refusal);
            return;
        }
        if (unchanged) {
            this.dialogRef.close();
            return;
        }
        this.sending = true;
        try {
            this.dialogRef.close(await this.send(name));
        } catch (error) {
            this.error.set(this.failureMessage(error));
        } finally {
            this.sending = false;
        }
    }
}
