// Ce que le hub refuserait, jugé avant l'envoi (US-ANG-005 CA-5) ; mêmes codes que ses refus (CA-8).
type UploadRefusal = 'INVALID_MEDIA_TYPE';

// Un wav se reconnaît à l'un de ses types ou à son extension : les navigateurs ne déclarent pas tous le même type (#225).
const WAV_TYPES = ['audio/wav', 'audio/x-wav', 'audio/wave'];
const WAV_EXTENSION = /\.wav$/i;

export function uploadRefusal(_name: string, file: File): UploadRefusal | null {
    const isWav = WAV_TYPES.includes(file.type) || WAV_EXTENSION.test(file.name);
    return isWav ? null : 'INVALID_MEDIA_TYPE';
}
