import { InjectionToken } from '@angular/core';
import { BrowserMonotonicClock } from './browser-monotonic-clock';

/** Une horloge qui ne recule jamais, en millisecondes : seule la différence de deux lectures a un sens. */
export interface MonotonicClock {
  now(): number;
}

export const MONOTONIC_CLOCK = new InjectionToken<MonotonicClock>('MonotonicClock', {
  providedIn: 'root',
  factory: () => new BrowserMonotonicClock(),
});
