// Ce que le hub refuserait, jugé avant l'envoi (US-ANG-005 CA-5) ; mêmes codes que ses refus (CA-8).
type UploadRefusal = 'INVALID_MEDIA_TYPE' | 'FILE_TOO_LARGE';

// Un wav se reconnaît à l'un de ses types ou à son extension : les navigateurs ne déclarent pas tous le même type (#225).
const WAV_TYPES = ['audio/wav', 'audio/x-wav', 'audio/wave'];
const WAV_EXTENSION = /\.wav$/i;

// « 10 Mo » du hub : 10 × 1024 × 1024 octets, cette taille comprise (US-017 CA-8).
const MAX_SIZE = 10 * 1024 * 1024;

export function uploadRefusal(_name: string, file: File): UploadRefusal | null {
    const isWav = WAV_TYPES.includes(file.type) || WAV_EXTENSION.test(file.name);
    if (!isWav) return 'INVALID_MEDIA_TYPE';
    return file.size > MAX_SIZE ? 'FILE_TOO_LARGE' : null;
}
