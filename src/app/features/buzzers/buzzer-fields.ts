// Les quatre champs que l'écran écrit dans `configuration` (contrat de US-FW-024, repris par US-ANG-012).
export interface BuzzerFieldValues {
    wifiSsid: string;
    wifiPassword: string;
    accountName: string;
    accountPassword: string;
}

type BuzzerField = keyof BuzzerFieldValues;

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

// Les champs hors de leurs bornes, en octets UTF-8 (US-ANG-012 CA-7).
export function invalidFields(values: BuzzerFieldValues): BuzzerField[] {
    const ssid = bytesOf(values.wifiSsid);
    const password = bytesOf(values.wifiPassword);
    const invalid: BuzzerField[] = [];
    if (ssid < 1 || ssid > 32) invalid.push('wifiSsid');
    if (password < 8 || password > 63) invalid.push('wifiPassword');
    return invalid;
}
