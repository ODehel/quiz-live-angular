import { computed, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

// La saisie d'un formulaire diffère-t-elle de ce qu'il contenait à l'ouverture ou au dernier `settle` ? Revenir à la valeur de départ n'est pas un changement.
// À créer dans le contexte d'injection du formulaire, après les signaux que `content` lit : son contenu de départ est pris aussitôt.
export class UnsavedChanges {
    private readonly current = computed(() => JSON.stringify(this.content()));
    private readonly settled = signal('');

    constructor(private readonly content: () => unknown) {
        this.settle();
        // Fermer ou recharger l'onglet ne passe pas par le routeur : seul le navigateur peut demander, avec son propre message.
        fromEvent<BeforeUnloadEvent>(inject(DOCUMENT).defaultView as Window, 'beforeunload')
            .pipe(takeUntilDestroyed(inject(DestroyRef)))
            .subscribe(event => {
                if (this.exist()) event.preventDefault();
            });
    }

    exist(): boolean {
        return this.current() !== this.settled();
    }

    // Le contenu actuel n'est plus à protéger : il vient d'être lu, enregistré, ou abandonné par le maître de jeu.
    settle(): void {
        this.settled.set(this.current());
    }
}
