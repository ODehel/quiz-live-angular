import { uploadRefusal } from './sound-fields';

describe('uploadRefusal (US-ANG-005 CA-5)', () => {
  const fileOf = (name: string, type: string) => new File(['RIFF'], name, { type });

  it.each([
    ['audio/mpeg', 'intro.mp3'],
    ['audio/ogg', 'intro.ogg'],
    ['', 'intro'],
    ['image/jpeg', 'wav.jpg'],
  ])('refuses a file typed "%s" and named "%s": neither the type nor the extension is wav', (type, name) => {
    expect(uploadRefusal('Générique', fileOf(name, type))).toBe('INVALID_MEDIA_TYPE');
  });
});
