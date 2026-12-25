import { Timer } from "./timer.interface";

export class BrowserTimer implements Timer {
    schedule(callback: () => void, delay: number): () => void {
        const handle = setTimeout(callback, delay);
        return () => clearTimeout(handle);
    }
}