import type { MonotonicClock } from './monotonic-clock';

export class BrowserMonotonicClock implements MonotonicClock {
  now(): number {
    return performance.now();
  }
}
