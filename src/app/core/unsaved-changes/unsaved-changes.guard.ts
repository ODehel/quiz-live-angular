import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmationService } from '../confirmation/confirmation.service';
import { UnsavedChanges } from './unsaved-changes';

export interface ProtectedForm {
    readonly unsavedChanges: UnsavedChanges;
}

const ERROR_PAGE_URL = '/error';

// Demande avant de quitter un formulaire dont la saisie serait perdue, quel que soit le chemin : « Annuler », sidebar, lien, retour arrière.
export const unsavedChangesGuard: CanDeactivateFn<ProtectedForm> = async ({ unsavedChanges }, _route, _state, next) => {
    const confirmation = inject(ConfirmationService);
    // Une confirmation encore ouverte appartient à une navigation que celle-ci remplace (page d'erreur, formulaire enregistré entre-temps).
    confirmation.dismiss();
    // La page d'erreur s'impose : rester sur le formulaire cacherait que le hub est perdu.
    if (next.url === ERROR_PAGE_URL || !unsavedChanges.exist()) return true;
    const leaves = await confirmation.ask({
        title: 'Quitter sans sauvegarder ?',
        message: 'Vous avez des modifications non enregistrées. Si vous quittez maintenant, elles seront perdues.',
        confirmLabel: 'Quitter quand même',
        cancelLabel: 'Continuer l\'édition',
        cancelIcon: 'arrow-left',
        variant: 'warning'
    });
    // La page demandée peut rediriger (partie en cours), donc rejouer cette garde : la saisie abandonnée n'est plus à protéger.
    if (leaves) unsavedChanges.settle();
    return leaves;
};
