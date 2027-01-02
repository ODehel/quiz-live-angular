export class UnsavedChanges {
    constructor(_content: () => unknown) {}

    exist(): boolean {
        return false;
    }

    markSaved(): void {}
}
