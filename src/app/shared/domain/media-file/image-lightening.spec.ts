import { fitWithin, IMAGE_MAX_BYTES, IMAGE_MAX_SIDE, ImageSource, lightenImage } from './image-lightening';

const fileOf = (name: string, type: string, size = 1) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};
const blobOf = (size: number) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });

describe('image-lightening', () => {
  describe('fitWithin', () => {
    it('shrinks the long side to the limit and keeps the ratio', () => {
      expect(fitWithin(4000, 3000, 800)).toEqual({ width: 800, height: 600 });
      expect(fitWithin(3000, 4000, 800)).toEqual({ width: 600, height: 800 });
    });

    it('never enlarges an image already within the limit', () => {
      expect(fitWithin(800, 480, 800)).toEqual({ width: 800, height: 480 });
      expect(fitWithin(100, 50, 800)).toEqual({ width: 100, height: 50 });
    });

    it('keeps at least one pixel on the short side', () => {
      expect(fitWithin(10000, 3, 800)).toEqual({ width: 800, height: 1 });
    });
  });

  describe('lightenImage', () => {
    const source = (width: number, height: number, sizeOf: (quality: number) => number) => {
      const encode = vi.fn<ImageSource['encode']>((_w, _h, quality) => Promise.resolve(blobOf(sizeOf(quality))));
      return { width, height, encode } satisfies ImageSource;
    };

    it('limits the photo to 800 px on the long side and 1 Mo', () => {
      expect(IMAGE_MAX_SIDE).toBe(800);
      expect(IMAGE_MAX_BYTES).toBe(1_000_000);
    });

    it('re-encodes even a jpeg already small and light, never sends the original', async () => {
      const image = source(800, 480, () => 100_000);

      const result = await lightenImage(fileOf('carte.jpg', 'image/jpeg', 300_000), image);

      expect(image.encode).toHaveBeenCalledWith(800, 480, 0.85);
      expect(result).toEqual(expect.objectContaining({ name: 'carte.jpg', type: 'image/jpeg' }));
    });

    it('encodes a big photo as a jpeg of 800 px, named after the original', async () => {
      const image = source(4000, 3000, () => 200_000);

      const result = await lightenImage(fileOf('vacances.JPG', 'image/jpeg', 5_000_000), image);

      expect(image.encode).toHaveBeenCalledWith(800, 600, 0.85);
      expect(result).toEqual(expect.objectContaining({ name: 'vacances.jpg', type: 'image/jpeg' }));
    });

    it('turns a small png into a jpeg', async () => {
      const image = source(300, 200, () => 20_000);

      const result = await lightenImage(fileOf('plan.png', 'image/png', 50_000), image);

      expect(image.encode).toHaveBeenCalledWith(300, 200, 0.85);
      expect(result).toEqual(expect.objectContaining({ name: 'plan.jpg', type: 'image/jpeg' }));
    });

    it('lowers the quality step by step until the photo is under 1 Mo', async () => {
      const image = source(4000, 3000, quality => (quality > 0.6 ? 1_200_000 : 900_000));

      const result = await lightenImage(fileOf('a.jpg', 'image/jpeg', 9_000_000), image);

      expect(image.encode.mock.calls.map(call => call[2])).toEqual([0.85, 0.7, 0.55]);
      expect(result!.size).toBe(900_000);
    });

    it('takes a photo of exactly 1 Mo and refuses one byte more', async () => {
      const exact = source(4000, 3000, () => IMAGE_MAX_BYTES);
      const over = source(4000, 3000, () => IMAGE_MAX_BYTES + 1);

      expect(await lightenImage(fileOf('a.jpg', 'image/jpeg', 9_000_000), exact)).not.toBeNull();
      expect(await lightenImage(fileOf('a.jpg', 'image/jpeg', 9_000_000), over)).toBeNull();
    });

    it('gives up with null when even the lowest quality is too heavy', async () => {
      const image = source(4000, 3000, () => 5_000_000);

      expect(await lightenImage(fileOf('a.jpg', 'image/jpeg', 9_000_000), image)).toBeNull();
      expect(image.encode.mock.calls.map(call => call[2])).toEqual([0.85, 0.7, 0.55, 0.4, 0.25]);
    });
  });
});
