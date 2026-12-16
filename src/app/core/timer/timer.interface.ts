export interface Timer {
    schedule(callback: () => void, delay: number): void;
}
