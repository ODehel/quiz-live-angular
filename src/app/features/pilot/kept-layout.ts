import { Injectable, inject, signal } from '@angular/core';
import { LOCAL_STORAGE } from '../../core/storage/local-storage';
import { Position } from './seat-layout';

// La clé de la disposition gardée dans le navigateur (celle de la maquette).
const LAYOUT_KEY = 'quizbuzzer.pilot.seats.v2';

// La disposition de la table gardée dans ce navigateur (`localStorage`, CA-82) : une position par numéro de buzzer, en proportion du plan.
@Injectable({ providedIn: 'root' })
export class KeptLayout {
  private readonly storage = inject(LOCAL_STORAGE);
  private readonly kept = signal(this.read());
  readonly positions = this.kept.asReadonly();

  // Garde ces positions, avec celles déjà gardées des autres buzzers (absents de la partie). Un stockage qui refuse l'écriture (quota, accès
  // interdit) est ignoré sans bruit, comme à la lecture : la disposition vaut pour cette visite, elle n'est pas gardée au rechargement.
  keep(positions: Record<number, Position>): void {
    this.kept.update(kept => ({ ...kept, ...positions }));
    try {
      this.storage.setItem(LAYOUT_KEY, JSON.stringify(this.kept()));
    } catch {
      // Rien à faire : voir ci-dessus.
    }
  }

  // Une valeur illisible ou mal formée, ou un stockage qui ne se lit pas, est ignorée en entier : l'ovale par défaut (décision #311).
  private read(): Record<number, Position> {
    try {
      const value: unknown = JSON.parse(this.storage.getItem(LAYOUT_KEY) ?? '{}');
      return isLayout(value) ? value : {};
    } catch {
      return {};
    }
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isPosition = (value: unknown): value is Position => isObject(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number';
const isLayout = (value: unknown): value is Record<number, Position> => isObject(value) && Object.values(value).every(isPosition);
