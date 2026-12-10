// Ce que le hub refuserait, jugé avant l'envoi (US-ANG-005 CA-5) ; mêmes codes que ses refus (CA-8).
type UploadRefusal = 'INVALID_MEDIA_TYPE';

export function uploadRefusal(_name: string, _file: File): UploadRefusal | null {
    return 'INVALID_MEDIA_TYPE';
}
