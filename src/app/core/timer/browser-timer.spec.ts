import { BrowserTimer } from './browser-timer';

describe('BrowserTimer', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('calls back once the delay has passed', () => {
        const callback = vi.fn();
        new BrowserTimer().schedule(callback, 1000);

        vi.advanceTimersByTime(999);
        expect(callback).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);

        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('never calls back once the wait is cancelled', () => {
        const callback = vi.fn();
        const cancel = new BrowserTimer().schedule(callback, 1000);

        cancel();
        vi.advanceTimersByTime(5000);

        expect(callback).not.toHaveBeenCalled();
    });
});
