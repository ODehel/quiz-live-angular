import { TestBed } from '@angular/core/testing';
import { ImageLightener, UnreadableImage } from './image-lightener';

describe('ImageLightener', () => {
  const bitmapOf = (width: number, height: number) => ({ width, height, close: vi.fn() });

  let context: { fillStyle: string; imageSmoothingQuality: string; fillRect: ReturnType<typeof vi.fn>; drawImage: ReturnType<typeof vi.fn> };
  let canvas: { width: number; height: number; getContext: ReturnType<typeof vi.fn>; toBlob: ReturnType<typeof vi.fn> };
  let sizes: number[];

  // Un canvas de pacotille : le poids de chaque JPEG est celui que le test donne pour la qualité demandée.
  const useCanvas = (sizeOf: (quality: number) => number | null) => {
    sizes = [];
    context = { fillStyle: '', imageSmoothingQuality: '', fillRect: vi.fn(), drawImage: vi.fn() };
    canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((done: (blob: Blob | null) => void, _type: string, quality: number) => {
        const size = sizeOf(quality);
        sizes.push(quality);
        done(size === null ? null : new Blob([new Uint8Array(size)], { type: 'image/jpeg' }));
      }),
    };
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => (tag === 'canvas' ? (canvas as unknown as HTMLCanvasElement) : create(tag)));
  };
  const stubBitmap = (bitmap: ReturnType<typeof bitmapOf>) => vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.resolve(bitmap)));
  const lightener = () => TestBed.inject(ImageLightener);
  const photo = () => new File(['x'], 'vacances.png', { type: 'image/png' });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws the photo at 800 px on a white background and gives back a jpeg named after it', async () => {
    const bitmap = bitmapOf(4000, 3000);
    stubBitmap(bitmap);
    useCanvas(() => 200_000);

    const result = await lightener().lighten(photo());

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
    expect(context.fillStyle).toBe('#fff');
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 800, 600);
    expect(context.imageSmoothingQuality).toBe('high');
    expect(result).toEqual(expect.objectContaining({ name: 'vacances.jpg', type: 'image/jpeg', size: 200_000 }));
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('reads the photo upright, as the browser orients it', async () => {
    stubBitmap(bitmapOf(10, 10));
    useCanvas(() => 1);
    const create = vi.mocked(globalThis.createImageBitmap);
    const file = photo();

    await lightener().lighten(file);

    expect(create).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
  });

  it('draws once, whatever the number of qualities tried', async () => {
    stubBitmap(bitmapOf(4000, 3000));
    useCanvas(quality => (quality > 0.6 ? 1_200_000 : 900_000));

    await lightener().lighten(photo());

    expect(sizes).toEqual([0.85, 0.7, 0.55]);
    expect(context.drawImage).toHaveBeenCalledOnce();
  });

  it('gives back null when the photo stays too heavy', async () => {
    const bitmap = bitmapOf(4000, 3000);
    stubBitmap(bitmap);
    useCanvas(() => 5_000_000);

    expect(await lightener().lighten(photo())).toBeNull();
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('rejects with UnreadableImage when the browser cannot decode the image', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.reject(new Error('decode'))));

    await expect(lightener().lighten(photo())).rejects.toBeInstanceOf(UnreadableImage);
  });

  it('frees the bitmap and rejects when the canvas is unavailable', async () => {
    const bitmap = bitmapOf(100, 100);
    stubBitmap(bitmap);
    useCanvas(() => 1);
    canvas.getContext.mockReturnValue(null);

    await expect(lightener().lighten(photo())).rejects.toThrow('canvas unavailable');
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('rejects when the browser cannot encode the jpeg', async () => {
    stubBitmap(bitmapOf(100, 100));
    useCanvas(() => null);

    await expect(lightener().lighten(photo())).rejects.toThrow('jpeg encoding failed');
  });
});
