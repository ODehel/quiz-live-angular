// Ce que le hub accepte d'un média de question : un jpeg ou un wav, 10 Mo au plus (hub US-016 CA-1, CA-2, CA-10, CA-11 ; décision #194).
export type MediaKind = 'image' | 'audio';
export type MediaRefusal = 'INVALID_MEDIA_TYPE' | 'FILE_TOO_LARGE';

// « 10 Mo » du hub : 10 × 1024 × 1024 octets, cette taille comprise.
export const MEDIA_MAX_SIZE = 10 * 1024 * 1024;

// Les navigateurs ne déclarent pas tous le même type : un fichier se reconnaît à l'un de ses types ou à son extension.
const JPEG_TYPES = ['image/jpeg'];
const JPEG_EXTENSION = /\.jpe?g$/i;
const WAV_TYPES = ['audio/wav', 'audio/x-wav', 'audio/wave'];
const WAV_EXTENSION = /\.wav$/i;

export const isJpeg = (file: File): boolean => JPEG_TYPES.includes(file.type) || JPEG_EXTENSION.test(file.name);
export const isWav = (file: File): boolean => WAV_TYPES.includes(file.type) || WAV_EXTENSION.test(file.name);

// Le type est jugé avant la taille, comme le hub.
export function mediaRefusal(kind: MediaKind, file: File): MediaRefusal | null {
  const accepted = kind === 'image' ? isJpeg(file) : isWav(file);
  if (!accepted) return 'INVALID_MEDIA_TYPE';
  return file.size > MEDIA_MAX_SIZE ? 'FILE_TOO_LARGE' : null;
}
