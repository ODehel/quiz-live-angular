import { Injectable } from '@angular/core';
import { ImageSource, lightenImage } from '../../shared/domain/media-file/image-lightening';

// Le navigateur ne sait pas lire cette image (fichier corrompu, format que le navigateur ne décode pas malgré son extension).
export class UnreadableImage extends Error {}

// Le navigateur décode la photo et la redessine plus petite ; les règles (taille, qualité, plafond) sont dans `lightenImage`.
@Injectable({ providedIn: 'root' })
export class ImageLightener {
  // Rend le JPEG à envoyer au hub, ou `null` s'il reste trop lourd ; rejette par `UnreadableImage` si l'image ne se décode pas.
  async lighten(file: File): Promise<File | null> {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
      throw new UnreadableImage();
    });
    try {
      return await lightenImage(file, sourceOf(bitmap));
    } finally {
      bitmap.close();
    }
  }
}

// Un seul canvas pour tous les paliers de qualité : l'image n'est dessinée qu'une fois par taille.
const sourceOf = (bitmap: ImageBitmap): ImageSource => {
  const canvas = document.createElement('canvas');
  let drawnAt = '';
  return {
    width: bitmap.width,
    height: bitmap.height,
    encode: (width, height, quality) => {
      if (drawnAt !== `${width}x${height}`) {
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (context === null) return Promise.reject(new Error('canvas unavailable'));
        // Un PNG transparent devient noir en JPEG : fond blanc.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, width, height);
        drawnAt = `${width}x${height}`;
      }
      return new Promise((resolve, reject) =>
        canvas.toBlob(blob => (blob === null ? reject(new Error('jpeg encoding failed')) : resolve(blob)), 'image/jpeg', quality),
      );
    },
  };
};
