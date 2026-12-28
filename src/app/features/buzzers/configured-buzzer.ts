import { BuzzerOutcome } from '../../core/bluetooth/buzzer-bluetooth';
import { FIELD_LABELS } from './buzzer-fields';

// Une ligne de « Buzzers configurés » (US-ANG-012 CA-13 à CA-15) ; `account` absent : la ligne n'en montre pas.
export interface ConfiguredBuzzer {
    name: string;
    account?: string;
    state: string;
    tone: 'saved' | 'error';
}

type Handled = Extract<BuzzerOutcome, { kind: 'saved' | 'refused' | 'failed' }>;

// Un champ hors du contrat (firmware plus récent) est nommé tel que le buzzer l'écrit, jamais « undefined » (CA-14).
const labelOf = (field: string) => (FIELD_LABELS as Record<string, string | undefined>)[field] ?? field;

const accountLabel = (account: string | null) => account ?? 'Sans compte';

export function configuredBuzzerOf(outcome: Handled): ConfiguredBuzzer {
    const name = outcome.name ?? '—';
    switch (outcome.kind) {
        case 'saved':
            return { name, account: accountLabel(outcome.account), state: 'Enregistré, il redémarre', tone: 'saved' };
        case 'refused':
            return { name, account: accountLabel(outcome.account), state: `Refusé : ${outcome.fields.map(field => labelOf(field)).join(', ')}`, tone: 'error' };
        case 'failed':
            return { name, state: 'Échec : connexion perdue ou pas de réponse', tone: 'error' };
    }
}
