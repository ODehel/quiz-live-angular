import { InjectionToken } from "@angular/core";
import { BrowserTimer } from "./browser-timer";
import { Timer } from "./timer.interface";

export const TIMER = new InjectionToken<Timer>('Timer', {
    providedIn: 'root',
    factory: () => new BrowserTimer()
});
