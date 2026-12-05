import { BrowserMonotonicClock } from './browser-monotonic-clock';

describe('BrowserMonotonicClock', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the monotonic clock of the browser, in milliseconds', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1234.5);

    expect(new BrowserMonotonicClock().now()).toBe(1234.5);
  });
});
