import { TestBed } from '@angular/core/testing';
import { BrowserMonotonicClock } from './browser-monotonic-clock';
import { MONOTONIC_CLOCK } from './monotonic-clock';

describe('MONOTONIC_CLOCK', () => {
  it('is the browser clock when nothing overrides it', () => {
    expect(TestBed.inject(MONOTONIC_CLOCK)).toBeInstanceOf(BrowserMonotonicClock);
  });
});
