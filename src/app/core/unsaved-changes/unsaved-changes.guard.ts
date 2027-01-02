import { CanDeactivateFn } from '@angular/router';
import { UnsavedChanges } from './unsaved-changes';

export interface ProtectedForm {
    readonly unsavedChanges: UnsavedChanges;
}

export const unsavedChangesGuard: CanDeactivateFn<ProtectedForm> = () => true;
