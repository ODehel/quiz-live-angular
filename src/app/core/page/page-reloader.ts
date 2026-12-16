import { InjectionToken } from "@angular/core";
import { BrowserPageReloader } from "./browser-page-reloader";
import { PageReloader } from "./page-reloader.interface";

export const PAGE_RELOADER = new InjectionToken<PageReloader>('PageReloader', {
    providedIn: 'root',
    factory: () => new BrowserPageReloader()
});
