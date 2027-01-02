import { BuzzerConfiguration, BuzzerField, Character } from '../../core/bluetooth/buzzer-bluetooth';

// Les champs de `configuration` que l'on saisit (contrat de US-FW-024, repris par US-ANG-012) ; l'empreinte du hub est lue, le personnage se choisit.
export type TypedField = Exclude<BuzzerField, 'hubFingerprint' | 'character'>;
export type BuzzerFieldValues = Record<TypedField, string>;

// Bornes en octets UTF-8 (US-FW-022 CA-7, recopiées dans US-ANG-012 CA-7).
const BOUNDS: Record<TypedField, { min: number; max: number }> = {
    wifiSsid: { min: 1, max: 32 },
    wifiPassword: { min: 8, max: 63 },
    accountName: { min: 1, max: 64 },
    accountPassword: { min: 12, max: 72 },
};

// Le compte est facultatif, mais ses deux champs vont ensemble : vides tous les deux, ils ne sont pas jugés.
const hasAccount = (values: BuzzerFieldValues) => values.accountName !== '' || values.accountPassword !== '';

// Libellés français des champs : messages de bornes (CA-7) et champs refusés par le buzzer (CA-14, US-ANG-013 CA-6).
export const FIELD_LABELS: Record<BuzzerField, string> = {
    wifiSsid: 'nom du Wi-Fi',
    wifiPassword: 'mot de passe du Wi-Fi',
    accountName: 'nom du compte',
    accountPassword: 'mot de passe du compte',
    hubFingerprint: 'empreinte du hub',
    character: 'personnage',
};

// Le message d'un champ hors de ses bornes (US-ANG-012 CA-7), dérivé des bornes jugées.
export function outOfBoundsMessage(field: TypedField): string {
    const { min, max } = BOUNDS[field];
    return `Le ${FIELD_LABELS[field]} doit faire de ${min} à ${max} octets`;
}

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

// Les champs hors de leurs bornes (US-ANG-012 CA-7).
export function invalidFields(values: BuzzerFieldValues): TypedField[] {
    const judged: TypedField[] = hasAccount(values)
        ? ['wifiSsid', 'wifiPassword', 'accountName', 'accountPassword']
        : ['wifiSsid', 'wifiPassword'];
    return judged.filter(field => {
        const { min, max } = BOUNDS[field];
        const length = bytesOf(values[field]);
        return length < min || length > max;
    });
}

// Ce que l'écran écrit dans `configuration` : le Wi-Fi, le compte s'il est rempli (US-ANG-012 CA-11), toujours l'empreinte du hub (US-ANG-013 CA-5),
// puis le personnage seulement s'il a été choisi (CA-19) : `identity` ne dit pas le réglage du buzzer, l'omettre le laisse tel quel.
export function configurationOf(values: BuzzerFieldValues, hubFingerprint: string, character: Character | null = null): BuzzerConfiguration {
    const { wifiSsid, wifiPassword, accountName, accountPassword } = values;
    const configuration: BuzzerConfiguration = hasAccount(values) ? { wifiSsid, wifiPassword, accountName, accountPassword, hubFingerprint } : { wifiSsid, wifiPassword, hubFingerprint };
    return character === null ? configuration : { ...configuration, character };
}
