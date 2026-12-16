import { ErrorService } from './error.service';
import { errorCasesExcept } from './error.test-helpers';

describe("ErrorService", () => {
    it("starts with no error", () => {
        const service = new ErrorService();
        expect(service.currentError()).toBeNull();
    });

    it.each(errorCasesExcept('invalid-credentials'))("stores a '$variant' error", ({ variant, call }) => {
        const service = new ErrorService();
        call(service);
        expect(service.currentError()?.variant).toBe(variant);
    });

    it("clears the current error", () => {
        const service = new ErrorService();
        service.notFound();
        service.clearError();
        expect(service.currentError()).toBeNull();
    });
});