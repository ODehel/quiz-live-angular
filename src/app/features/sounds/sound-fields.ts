import { isWav, MEDIA_MAX_SIZE } from '../../shared/domain/media-file/media-file';
import { cleanedName } from '../../shared/domain/quiz-name/quiz-name';

// Ce que le hub refuserait, jugé avant l'envoi (US-ANG-005 CA-5) ; mêmes codes que ses refus (CA-8).
export type UploadRefusal = 'VALIDATION_ERROR' | 'INVALID_MEDIA_TYPE' | 'FILE_TOO_LARGE';

// Le nom du hub : de 1 à 100 caractères comptés en points de code, une fois normalisé (US-017 CA-3, CA-4).
const NAME = /^.{1,100}$/u;

// Le nom est jugé avant le fichier, comme le hub (décision #10 du hub) ; le type avant la taille.
export function uploadRefusal(name: string, file: File): UploadRefusal | null {
    if (!NAME.test(cleanedName(name))) return 'VALIDATION_ERROR';
    if (!isWav(file)) return 'INVALID_MEDIA_TYPE';
    return file.size > MEDIA_MAX_SIZE ? 'FILE_TOO_LARGE' : null;
}

// Le nom proposé pour un fichier choisi : son nom sans sa dernière extension (US-ANG-005 CA-4).
export function nameOf(file: File): string {
    return file.name.replace(/\.[^.]*$/, '');
}
