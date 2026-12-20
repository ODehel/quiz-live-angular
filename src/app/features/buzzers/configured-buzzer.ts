import { BuzzerField, BuzzerOutcome } from '../../core/bluetooth/buzzer-bluetooth';

// Une ligne de « Buzzers configurés » (US-ANG-012 CA-13 à CA-15) ; `account` absent : la ligne n'en montre pas.
export interface ConfiguredBuzzer {
    name: string;
    account?: string;
    state: string;
    tone: 'saved' | 'error';
}

// Libellés français des champs refusés (CA-14).
const FIELD_LABELS: Record<BuzzerField, string> = {
    wifiSsid: 'nom du Wi-Fi',
    wifiPassword: 'mot de passe du Wi-Fi',
    accountName: 'nom du compte',
    accountPassword: 'mot de passe du compte',
};

type Handled = Extract<BuzzerOutcome, { kind: 'saved' | 'refused' | 'failed' }>;

const accountLabel = (account: string | null) => account ?? 'Sans compte';

export function configuredBuzzerOf(outcome: Handled): ConfiguredBuzzer {
    const name = outcome.name ?? '—';
    switch (outcome.kind) {
        case 'saved':
            return { name, account: accountLabel(outcome.account), state: 'Enregistré, il redémarre', tone: 'saved' };
        case 'refused':
            return { name, account: accountLabel(outcome.account), state: `Refusé : ${outcome.fields.map(field => FIELD_LABELS[field]).join(', ')}`, tone: 'error' };
        case 'failed':
            return { name, state: 'Échec : connexion perdue ou pas de réponse', tone: 'error' };
    }
}
