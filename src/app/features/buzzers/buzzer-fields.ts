// Les quatre champs que l'écran écrit dans `configuration` (contrat de US-FW-024, repris par US-ANG-012).
export interface BuzzerFieldValues {
    wifiSsid: string;
    wifiPassword: string;
    accountName: string;
    accountPassword: string;
}

type BuzzerField = keyof BuzzerFieldValues;

// Bornes en octets UTF-8 (US-FW-022 CA-7, recopiées dans US-ANG-012 CA-7).
const BOUNDS: Partial<Record<BuzzerField, { min: number; max: number }>> = {
    wifiSsid: { min: 1, max: 32 },
    wifiPassword: { min: 8, max: 63 },
};

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

// Les champs hors de leurs bornes (US-ANG-012 CA-7).
export function invalidFields(values: BuzzerFieldValues): BuzzerField[] {
    return (Object.keys(BOUNDS) as BuzzerField[]).filter(field => {
        const { min, max } = BOUNDS[field]!;
        const length = bytesOf(values[field]);
        return length < min || length > max;
    });
}
