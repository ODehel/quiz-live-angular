// Ce que l'application accepte d'un média de question : une photo (jpeg, png, webp) ou un wav, 10 Mo au plus ; le hub, lui, ne reçoit que du jpeg et du wav (hub US-016 CA-1, CA-2, CA-10, CA-11 ; décision #194).
export type MediaKind = 'image' | 'audio';
export type MediaRefusal = 'INVALID_MEDIA_TYPE' | 'FILE_TOO_LARGE';

// « 10 Mo » du hub : 10 × 1024 × 1024 octets, cette taille comprise.
export const MEDIA_MAX_SIZE = 10 * 1024 * 1024;

// Les navigateurs ne déclarent pas tous le même type : un fichier se reconnaît à l'un de ses types ou à son extension.
const JPEG_TYPES = ['image/jpeg'];
const JPEG_EXTENSION = /\.jpe?g$/i;
const PNG_TYPES = ['image/png'];
const PNG_EXTENSION = /\.png$/i;
const WEBP_TYPES = ['image/webp'];
const WEBP_EXTENSION = /\.webp$/i;
const WAV_TYPES = ['audio/wav', 'audio/x-wav', 'audio/wave'];
const WAV_EXTENSION = /\.wav$/i;

export const isJpeg = (file: File): boolean => JPEG_TYPES.includes(file.type) || JPEG_EXTENSION.test(file.name);
const isPng = (file: File): boolean => PNG_TYPES.includes(file.type) || PNG_EXTENSION.test(file.name);
const isWebp = (file: File): boolean => WEBP_TYPES.includes(file.type) || WEBP_EXTENSION.test(file.name);
// Une photo se choisit en JPEG, PNG ou WebP : l'application la réduit en JPEG avant l'envoi, le hub n'en reçoit que du JPEG.
export const isImage = (file: File): boolean => isJpeg(file) || isPng(file) || isWebp(file);
export const isWav = (file: File): boolean => WAV_TYPES.includes(file.type) || WAV_EXTENSION.test(file.name);

// Le type est jugé avant la taille, comme le hub.
export function mediaRefusal(kind: MediaKind, file: File): MediaRefusal | null {
  const accepted = kind === 'image' ? isImage(file) : isWav(file);
  if (!accepted) return 'INVALID_MEDIA_TYPE';
  return file.size > MEDIA_MAX_SIZE ? 'FILE_TOO_LARGE' : null;
}
