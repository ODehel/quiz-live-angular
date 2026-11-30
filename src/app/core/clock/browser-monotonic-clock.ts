export class BrowserMonotonicClock {
  now(): number {
    return performance.now();
  }
}
