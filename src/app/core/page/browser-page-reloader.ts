import { PageReloader } from "./page-reloader.interface";

export class BrowserPageReloader implements PageReloader {
    reloadFromRoot(): void {
        window.location.assign('/');
    }
}
