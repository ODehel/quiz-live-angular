// La photo d'une question doit tenir sur l'écran du buzzer et dans son plafond de poids : 800 px au plus sur le grand côté, moins de 1 Mo,
// en JPEG (firmware US-FW-020 : une photo plus lourde ou d'un autre format laisse l'écran d'attente).
export const IMAGE_MAX_SIDE = 800;
// 1 Mo du buzzer, pris en 10⁶ octets : sous 10⁶ comme sous 2²⁰, la photo passe.
export const IMAGE_MAX_BYTES = 1_000_000;

// Du plus fin au plus léger : la première qualité qui passe sous le plafond gagne.
const QUALITIES = [0.85, 0.7, 0.55, 0.4, 0.25];

// Ce que la couche navigateur sait faire d'une image décodée : la redessiner plus petite et l'encoder en JPEG.
export interface ImageSource {
  readonly width: number;
  readonly height: number;
  encode(width: number, height: number, quality: number): Promise<Blob>;
}

export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const ratio = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

const jpegNameOf = (name: string) => `${name.replace(/\.[^./\\]*$/, '')}.jpg`;

// Rend un JPEG réduit, toujours ré-encodé : le buzzer ne lit qu'un JPEG de base (pas progressif), et l'encodage met la photo à l'endroit (EXIF).
// `null` si même la qualité la plus basse reste trop lourde.
export async function lightenImage(file: File, source: ImageSource): Promise<File | null> {
  const { width, height } = fitWithin(source.width, source.height, IMAGE_MAX_SIDE);
  for (const quality of QUALITIES) {
    const blob = await source.encode(width, height, quality);
    if (blob.size <= IMAGE_MAX_BYTES) return new File([blob], jpegNameOf(file.name), { type: 'image/jpeg' });
  }
  return null;
}
