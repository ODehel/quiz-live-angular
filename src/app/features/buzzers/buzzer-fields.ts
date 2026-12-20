// Les quatre champs que l'écran écrit dans `configuration` (contrat de US-FW-024, repris par US-ANG-012).
export interface BuzzerFieldValues {
    wifiSsid: string;
    wifiPassword: string;
    accountName: string;
    accountPassword: string;
}

type BuzzerField = keyof BuzzerFieldValues;

// Bornes en octets UTF-8 (US-FW-022 CA-7, recopiées dans US-ANG-012 CA-7).
const BOUNDS: Record<BuzzerField, { min: number; max: number }> = {
    wifiSsid: { min: 1, max: 32 },
    wifiPassword: { min: 8, max: 63 },
    accountName: { min: 1, max: 64 },
    accountPassword: { min: 12, max: 72 },
};

// Le compte est facultatif, mais ses deux champs vont ensemble : vides tous les deux, ils ne sont pas jugés.
const hasAccount = (values: BuzzerFieldValues) => values.accountName !== '' || values.accountPassword !== '';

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
