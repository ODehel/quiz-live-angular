import type { MonotonicClock } from './monotonic-clock.interface';

export class BrowserMonotonicClock implements MonotonicClock {
  now(): number {
    return performance.now();
  }
}
