import { BuzzerConfiguration, BuzzerField } from '../../core/bluetooth/buzzer-bluetooth';

// Les quatre champs que l'écran écrit dans `configuration` (contrat de US-FW-024, repris par US-ANG-012).
export type BuzzerFieldValues = Record<BuzzerField, string>;

// Bornes en octets UTF-8 (US-FW-022 CA-7, recopiées dans US-ANG-012 CA-7).
const BOUNDS: Record<BuzzerField, { min: number; max: number }> = {
    wifiSsid: { min: 1, max: 32 },
    wifiPassword: { min: 8, max: 63 },
    accountName: { min: 1, max: 64 },
    accountPassword: { min: 12, max: 72 },
};

// Le compte est facultatif, mais ses deux champs vont ensemble : vides tous les deux, ils ne sont pas jugés.
const hasAccount = (values: BuzzerFieldValues) => values.accountName !== '' || values.accountPassword !== '';

// Libellés français des champs : messages de bornes (CA-7) et champs refusés par le buzzer (CA-14).
export const FIELD_LABELS: Record<BuzzerField, string> = {
    wifiSsid: 'nom du Wi-Fi',
    wifiPassword: 'mot de passe du Wi-Fi',
    accountName: 'nom du compte',
    accountPassword: 'mot de passe du compte',
};

// Le message d'un champ hors de ses bornes (US-ANG-012 CA-7), dérivé des bornes jugées.
export function outOfBoundsMessage(field: BuzzerField): string {
    const { min, max } = BOUNDS[field];
    return `Le ${FIELD_LABELS[field]} doit faire de ${min} à ${max} octets`;
}

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

// Les champs hors de leurs bornes (US-ANG-012 CA-7).
export function invalidFields(values: BuzzerFieldValues): BuzzerField[] {
    const judged: BuzzerField[] = hasAccount(values)
        ? ['wifiSsid', 'wifiPassword', 'accountName', 'accountPassword']
        : ['wifiSsid', 'wifiPassword'];
    return judged.filter(field => {
        const { min, max } = BOUNDS[field];
        const length = bytesOf(values[field]);
        return length < min || length > max;
    });
}

// Ce que l'écran écrit dans `configuration` : le Wi-Fi, le compte s'il est rempli (US-ANG-012 CA-11) et toujours l'empreinte du hub (US-ANG-013 CA-5).
export function configurationOf(values: BuzzerFieldValues, hubFingerprint: string): BuzzerConfiguration {
    const { wifiSsid, wifiPassword, accountName, accountPassword } = values;
    return hasAccount(values) ? { wifiSsid, wifiPassword, accountName, accountPassword, hubFingerprint } : { wifiSsid, wifiPassword, hubFingerprint };
}
