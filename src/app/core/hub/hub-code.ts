import { HttpErrorResponse } from '@angular/common/http';

// Le code d'erreur que le hub met dans le corps de son refus (`{ status, error, message }`).
export function hubCodeOf(error: unknown): unknown {
    return error instanceof HttpErrorResponse ? error.error?.error : undefined;
}
