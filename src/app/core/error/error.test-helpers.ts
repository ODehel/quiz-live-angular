import { ErrorContext, ErrorService } from './error.service';

export type ErrorVariant = ErrorContext['variant'];

export interface ErrorCase {
    variant: ErrorVariant;
    call: (s: ErrorService) => void;
}

export const ERROR_CASES: ErrorCase[] = [
    { variant: 'not-found', call: s => s.notFound() },
    { variant: 'connection-lost', call: s => s.connectionLost() },
    { variant: 'server-error', call: s => s.serverError() },
    { variant: 'game-corrupted', call: s => s.gameCorrupted() },
    { variant: 'invalid-credentials', call: s => s.invalidCredentials() },
    { variant: 'session-replaced', call: s => s.sessionReplaced() }
];

export function errorCasesExcept(...excluded: ErrorVariant[]): ErrorCase[] {
    return ERROR_CASES.filter(errorCase => !excluded.includes(errorCase.variant));
}

export function errorCasesWith<T extends object>(extras: Record<ErrorVariant, T>): (ErrorCase & T)[] {
    return ERROR_CASES.map(errorCase => ({ ...errorCase, ...extras[errorCase.variant] }));
}
