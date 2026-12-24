import { isImage, isJpeg, isWav, MEDIA_MAX_SIZE, mediaRefusal } from './media-file';

const fileOf = (name: string, type: string, size = 1) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

describe('media-file', () => {
  it.each([
    ['image/jpeg', 'photo.bin'],
    ['', 'photo.jpg'],
    ['application/octet-stream', 'PHOTO.JPEG'],
  ])('recognises a jpeg by its type or its extension (%s, %s)', (type, name) => {
    expect(isJpeg(fileOf(name, type))).toBe(true);
  });

  it.each([
    ['image/png', 'photo.png'],
    ['image/gif', 'photo.jpg.gif'],
  ])('does not take %s %s for a jpeg', (type, name) => {
    expect(isJpeg(fileOf(name, type))).toBe(false);
  });

  it.each([
    ['audio/wav', 'son.bin'],
    ['audio/x-wav', 'son.bin'],
    ['audio/wave', 'son.bin'],
    ['application/octet-stream', 'SON.WAV'],
  ])('recognises a wav by its type or its extension (%s, %s)', (type, name) => {
    expect(isWav(fileOf(name, type))).toBe(true);
  });

  it('does not take an mp3 for a wav', () => {
    expect(isWav(fileOf('son.mp3', 'audio/mpeg'))).toBe(false);
  });

  it.each([
    ['image/jpeg', 'photo.bin'],
    ['image/png', 'photo.bin'],
    ['image/webp', 'photo.bin'],
    ['', 'PHOTO.PNG'],
    ['application/octet-stream', 'photo.webp'],
    ['', 'photo.jpeg'],
  ])('recognises a photo as a jpeg, a png or a webp, by its type or its extension (%s, %s)', (type, name) => {
    expect(isImage(fileOf(name, type))).toBe(true);
  });

  it.each([
    ['image/gif', 'photo.gif'],
    ['image/heic', 'photo.heic'],
    ['audio/wav', 'son.wav'],
  ])('does not take %s %s for a photo', (type, name) => {
    expect(isImage(fileOf(name, type))).toBe(false);
  });

  it('accepts a jpeg, a png or a webp for an image and a wav for a sound', () => {
    expect(mediaRefusal('image', fileOf('a.png', 'image/png'))).toBeNull();
    expect(mediaRefusal('image', fileOf('a.webp', 'image/webp'))).toBeNull();
    expect(mediaRefusal('image', fileOf('a.jpg', 'image/jpeg'))).toBeNull();
    expect(mediaRefusal('audio', fileOf('a.wav', 'audio/wav'))).toBeNull();
  });

  it('refuses a wav for an image and a jpeg for a sound', () => {
    expect(mediaRefusal('image', fileOf('a.wav', 'audio/wav'))).toBe('INVALID_MEDIA_TYPE');
    expect(mediaRefusal('audio', fileOf('a.jpg', 'image/jpeg'))).toBe('INVALID_MEDIA_TYPE');
  });

  it('accepts a file of exactly 10 Mo and refuses one byte more', () => {
    expect(MEDIA_MAX_SIZE).toBe(10 * 1024 * 1024);
    expect(mediaRefusal('image', fileOf('a.jpg', 'image/jpeg', MEDIA_MAX_SIZE))).toBeNull();
    expect(mediaRefusal('image', fileOf('a.jpg', 'image/jpeg', MEDIA_MAX_SIZE + 1))).toBe('FILE_TOO_LARGE');
  });

  it('judges the type before the size', () => {
    expect(mediaRefusal('image', fileOf('a.gif', 'image/gif', MEDIA_MAX_SIZE + 1))).toBe('INVALID_MEDIA_TYPE');
  });
});
