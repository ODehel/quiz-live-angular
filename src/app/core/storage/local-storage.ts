import { InjectionToken } from '@angular/core';

// Le stockage du navigateur qui survit au rechargement (`localStorage`), réduit à ce que l'application en lit et en écrit.
export type BrowserStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const LOCAL_STORAGE = new InjectionToken<BrowserStorage>('LocalStorage', {
  providedIn: 'root',
  factory: () => localStorage,
});
