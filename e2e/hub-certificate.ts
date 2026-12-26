import { connect } from 'node:tls';
import { HUB_PORT, publishedFingerprint } from './hub';

// L'empreinte SHA-256 du certificat que le hub présente vraiment en TLS, calculée par le client, dans la forme de US-ANG-013 CA-2 :
// 64 chiffres hexadécimaux en minuscules, sans séparateur.
export function servedFingerprint(): Promise<string> {
    return new Promise((resolve, reject) => {
        const socket = connect({ host: 'localhost', port: HUB_PORT, rejectUnauthorized: false }, () => {
            resolve(socket.getPeerCertificate().fingerprint256.replaceAll(':', '').toLowerCase());
            socket.end();
        });
        socket.once('error', reject);
    });
}

// L'épinglage d'un buzzer (US-FW-025 CA-7) : le certificat présenté doit être celui dont le hub publie l'empreinte.
export async function pinHubCertificate(): Promise<void> {
    const [published, served] = await Promise.all([publishedFingerprint(), servedFingerprint()]);
    if (published !== served) {
        throw new Error(`the hub publishes the fingerprint ${published} but serves the certificate ${served}`);
    }
}
