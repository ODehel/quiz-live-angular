import { InjectionToken } from '@angular/core';
import { BrowserMonotonicClock } from './browser-monotonic-clock';
import type { MonotonicClock } from './monotonic-clock.interface';

export const MONOTONIC_CLOCK = new InjectionToken<MonotonicClock>('MonotonicClock', {
  providedIn: 'root',
  factory: () => new BrowserMonotonicClock(),
});
